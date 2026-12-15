import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isBillingEnabled } from "@/lib/billing/config";
import {
  isRazorpayConfigured,
  isStripeConfigured,
  resolveAppOrigin,
} from "@/lib/billing/gateway";
import {
  cancelRazorpaySubscription,
  fetchRazorpaySubscription,
} from "@/lib/billing/razorpay";
import { createStripePortalSession } from "@/lib/billing/stripe";
import {
  syncFromRazorpaySubscription,
  upsertSubscriptionRecord,
} from "@/lib/billing/subscriptions";
import type { Subscription } from "@/types";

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

  const rawBody = await request.json().catch(() => null);
  const action =
    rawBody && typeof rawBody === "object"
      ? (rawBody as Record<string, unknown>).action
      : undefined;

  const { data: subRow, error: subError } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (subError) {
    return NextResponse.json({ error: subError.message }, { status: 500 });
  }

  const subscription = (subRow as Subscription | null) ?? null;
  if (!subscription) {
    return NextResponse.json(
      { error: "No active billing subscription found." },
      { status: 400 }
    );
  }

  const origin = resolveAppOrigin(request);

  if (subscription.provider === "stripe") {
    if (!isStripeConfigured()) {
      return NextResponse.json(
        { error: "Stripe is not configured on the server." },
        { status: 503 }
      );
    }
    if (!subscription.provider_customer_id) {
      return NextResponse.json(
        { error: "No Stripe customer record is linked to this account." },
        { status: 400 }
      );
    }

    try {
      const portal = await createStripePortalSession({
        customerId: subscription.provider_customer_id,
        returnUrl: `${origin}/dashboard/settings`,
      });
      return NextResponse.json({ provider: "stripe", url: portal.url });
    } catch (err) {
      console.error("[POST /api/billing/portal] Stripe error:", err);
      const message = err instanceof Error ? err.message : "Failed to open billing portal.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  if (subscription.provider === "razorpay") {
    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay is not configured on the server." },
        { status: 503 }
      );
    }
    if (!subscription.provider_subscription_id) {
      return NextResponse.json(
        { error: "No Razorpay subscription is linked to this account." },
        { status: 400 }
      );
    }

    try {
      if (action === "cancel") {
        const updated = await cancelRazorpaySubscription(
          subscription.provider_subscription_id,
          true
        );

        if (updated.status === "cancelled") {
          await syncFromRazorpaySubscription(updated, {
            userId: user.id,
            planId: subscription.plan_id,
            billingCycle: subscription.billing_cycle,
          });
        } else {
          await upsertSubscriptionRecord({
            userId: user.id,
            planId: subscription.plan_id,
            billingCycle: subscription.billing_cycle,
            status: subscription.status,
            provider: "razorpay",
            providerCustomerId: subscription.provider_customer_id,
            providerSubscriptionId: subscription.provider_subscription_id,
            currentPeriodStart: subscription.current_period_start,
            currentPeriodEnd: subscription.current_period_end,
            cancelAtPeriodEnd: true,
          });
        }

        return NextResponse.json({
          provider: "razorpay",
          canceledAtPeriodEnd: true,
        });
      }

      const rzpSub = await fetchRazorpaySubscription(subscription.provider_subscription_id);
      return NextResponse.json({
        provider: "razorpay",
        url: rzpSub.short_url ?? null,
        canCancelInApp: true,
      });
    } catch (err) {
      console.error("[POST /api/billing/portal] Razorpay error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to manage Razorpay subscription.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  return NextResponse.json(
    {
      error:
        subscription.provider === "manual"
          ? "This plan was assigned manually by an administrator."
          : "No external billing provider is linked to this subscription.",
    },
    { status: 400 }
  );
}
