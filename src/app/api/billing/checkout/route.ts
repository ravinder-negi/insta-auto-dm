import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isBillingEnabled } from "@/lib/billing/config";
import { normalizePlan } from "@/lib/plans/limits";
import {
  isRazorpayConfigured,
  isStripeConfigured,
  resolveAppOrigin,
  resolveBillingProvider,
} from "@/lib/billing/gateway";
import { createRazorpaySubscriptionCheckout } from "@/lib/billing/razorpay";
import { createStripeCheckoutSession, createStripePortalSession } from "@/lib/billing/stripe";
import type { BillingCycle, Plan, Subscription } from "@/types";

export async function POST(request: NextRequest) {
  if (!isBillingEnabled) {
    return NextResponse.json(
      { error: "Billing is currently disabled." },
      { status: 403 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawPlanId =
    body && typeof body === "object" ? (body as Record<string, unknown>).plan_id : undefined;
  const rawCycle =
    body && typeof body === "object" ? (body as Record<string, unknown>).billing_cycle : undefined;

  const planId = typeof rawPlanId === "string" ? rawPlanId.trim() : "";
  const billingCycle: BillingCycle | null =
    rawCycle === "monthly" || rawCycle === "yearly" ? rawCycle : null;

  if (!planId || !billingCycle) {
    return NextResponse.json(
      { error: "plan_id and billing_cycle ('monthly' | 'yearly') are required." },
      { status: 400 }
    );
  }

  if (planId.startsWith("fallback-")) {
    return NextResponse.json(
      { error: "Billing plans are not yet initialized in the database." },
      { status: 400 }
    );
  }

  const [{ data: planRow, error: planError }, { data: subRow }] = await Promise.all([
    supabase
      .from("plans")
      .select("*")
      .eq("id", planId)
      .eq("is_active", true)
      .maybeSingle(),
    supabase.from("subscriptions").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  if (planError) {
    return NextResponse.json({ error: planError.message }, { status: 500 });
  }
  if (!planRow) {
    return NextResponse.json({ error: "Selected plan is no longer available." }, { status: 404 });
  }

  const plan = normalizePlan(planRow as Plan);
  const existingSub = (subRow as Subscription | null) ?? null;
  const isEntitledExternalSub =
    existingSub &&
    (existingSub.status === "active" || existingSub.status === "trialing") &&
    Boolean(existingSub.provider_subscription_id);

  const origin = resolveAppOrigin(request);

  // If the user already has an active Stripe subscription, route upgrades, downgrades,
  // and cycle switches through the Billing Portal so Stripe handles proration safely.
  if (
    isEntitledExternalSub &&
    existingSub.provider === "stripe" &&
    existingSub.provider_customer_id
  ) {
    if (!isStripeConfigured()) {
      return NextResponse.json(
        { error: "Stripe is not configured on the server." },
        { status: 503 }
      );
    }

    try {
      const portal = await createStripePortalSession({
        customerId: existingSub.provider_customer_id,
        returnUrl: `${origin}/dashboard/settings`,
      });
      return NextResponse.json({ provider: "stripe", url: portal.url, via: "portal" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to open billing portal.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  const priceCents =
    billingCycle === "yearly" ? plan.yearly_price_cents : plan.monthly_price_cents;

  if (plan.slug === "free" || priceCents <= 0) {
    if (isEntitledExternalSub && existingSub.provider === "razorpay") {
      return NextResponse.json(
        {
          error:
            "Manage or cancel your active Razorpay subscription from Workspace Settings.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "No checkout session is needed for a free plan." },
      { status: 400 }
    );
  }

  if (isEntitledExternalSub && existingSub.provider === "razorpay") {
    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay is not configured on the server." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error:
          "Please cancel your active Razorpay subscription in Workspace Settings before switching plans.",
      },
      { status: 409 }
    );
  }

  const provider = resolveBillingProvider(plan);
  if (!provider) {
    return NextResponse.json(
      {
        error:
          "Payment gateway is not configured yet. Add Stripe or Razorpay credentials to continue.",
      },
      { status: 503 }
    );
  }

  try {
    if (provider === "stripe") {
      const session = await createStripeCheckoutSession({
        userId: user.id,
        userEmail: user.email ?? null,
        plan,
        billingCycle,
        customerId:
          existingSub?.provider === "stripe" ? existingSub.provider_customer_id : null,
        successUrl: `${origin}/dashboard/settings?billing=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/dashboard/settings?billing=canceled`,
      });

      if (!session.url) {
        return NextResponse.json(
          { error: "Stripe did not return a checkout URL." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        provider: "stripe",
        url: session.url,
        sessionId: session.id,
      });
    }

    const rzpSubscription = await createRazorpaySubscriptionCheckout({
      userId: user.id,
      userEmail: user.email ?? null,
      plan,
      billingCycle,
    });

    if (!rzpSubscription.short_url) {
      return NextResponse.json(
        { error: "Razorpay did not return a checkout URL." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      provider: "razorpay",
      url: rzpSubscription.short_url,
      subscriptionId: rzpSubscription.id,
    });
  } catch (err) {
    console.error("[POST /api/billing/checkout] error:", err);
    const message = err instanceof Error ? err.message : "Failed to start checkout.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
