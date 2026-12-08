import "server-only";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle, Subscription, SubscriptionStatus } from "@/types";
import type { BillingProviderName } from "./gateway";
import {
  retrieveStripeCheckoutSession,
  retrieveStripeSubscription,
  type StripeSubscription,
} from "./stripe";
import type { RazorpaySubscription } from "./razorpay";

function unixToIso(seconds?: number | null): string | null {
  if (!seconds || !Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000).toISOString();
}

export function mapStripeStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
    case "incomplete":
    case "paused":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
    default:
      return "canceled";
  }
}

export function mapRazorpayStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
    case "authenticated":
      return "active";
    case "pending":
    case "halted":
      return "past_due";
    case "cancelled":
    case "completed":
    case "expired":
    default:
      return "canceled";
  }
}

function revalidateBillingPaths() {
  try {
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/admin/plans", "layout");
    revalidatePath("/dashboard", "layout");
  } catch {
    // Route handlers without request render context can safely skip revalidation.
  }
}

function isMissingTableError(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205"));
}

/**
 * Checks whether a webhook event ID was already processed.
 */
export async function hasProcessedWebhookEvent(eventId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("billing_webhook_events")
    .select("event_id")
    .eq("event_id", eventId)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return false;
    throw new Error(error.message);
  }
  return Boolean(data);
}

/**
 * Records a successfully processed webhook event ID for idempotency.
 */
export async function recordWebhookEvent(
  eventId: string,
  provider: BillingProviderName,
  eventType: string
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("billing_webhook_events").upsert(
    {
      event_id: eventId,
      provider,
      event_type: eventType,
    },
    { onConflict: "event_id", ignoreDuplicates: true }
  );

  if (error && !isMissingTableError(error)) {
    throw new Error(error.message);
  }
}

/**
 * Resolves a local `plans.id` and `billing_cycle` from metadata or provider price/plan IDs.
 */
async function resolvePlanAndCycle({
  metadataPlanId,
  metadataCycle,
  providerPriceOrPlanId,
  fallbackInterval,
  existingSub,
}: {
  metadataPlanId?: string | null;
  metadataCycle?: string | null;
  providerPriceOrPlanId?: string | null;
  fallbackInterval?: string | null;
  existingSub?: Pick<Subscription, "plan_id" | "billing_cycle"> | null;
}): Promise<{ planId: string | null; billingCycle: BillingCycle }> {
  const admin = createAdminClient();

  const billingCycle: BillingCycle =
    metadataCycle === "yearly" || metadataCycle === "monthly"
      ? metadataCycle
      : fallbackInterval === "year" || fallbackInterval === "yearly"
        ? "yearly"
        : existingSub?.billing_cycle ?? "monthly";

  if (metadataPlanId) {
    const { data: planById } = await admin
      .from("plans")
      .select("id")
      .eq("id", metadataPlanId)
      .maybeSingle();
    if (planById) {
      return { planId: planById.id, billingCycle };
    }
  }

  if (providerPriceOrPlanId) {
    const { data: monthlyMatch } = await admin
      .from("plans")
      .select("id")
      .eq("provider_monthly_id", providerPriceOrPlanId)
      .maybeSingle();
    if (monthlyMatch) {
      return { planId: monthlyMatch.id, billingCycle: "monthly" };
    }

    const { data: yearlyMatch } = await admin
      .from("plans")
      .select("id")
      .eq("provider_yearly_id", providerPriceOrPlanId)
      .maybeSingle();
    if (yearlyMatch) {
      return { planId: yearlyMatch.id, billingCycle: "yearly" };
    }
  }

  if (existingSub?.plan_id) {
    return { planId: existingSub.plan_id, billingCycle };
  }

  return { planId: null, billingCycle };
}

async function findExistingSubscription({
  userId,
  providerSubscriptionId,
  providerCustomerId,
}: {
  userId?: string | null;
  providerSubscriptionId?: string | null;
  providerCustomerId?: string | null;
}): Promise<Subscription | null> {
  const admin = createAdminClient();

  if (userId) {
    const { data } = await admin
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (data) return data as Subscription;
  }

  if (providerSubscriptionId) {
    const { data } = await admin
      .from("subscriptions")
      .select("*")
      .eq("provider_subscription_id", providerSubscriptionId)
      .maybeSingle();
    if (data) return data as Subscription;
  }

  if (providerCustomerId) {
    const { data } = await admin
      .from("subscriptions")
      .select("*")
      .eq("provider_customer_id", providerCustomerId)
      .maybeSingle();
    if (data) return data as Subscription;
  }

  return null;
}

export async function upsertSubscriptionRecord(payload: {
  userId: string;
  planId: string;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  provider: BillingProviderName;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("subscriptions").upsert(
    {
      user_id: payload.userId,
      plan_id: payload.planId,
      billing_cycle: payload.billingCycle,
      status: payload.status,
      provider: payload.provider,
      provider_customer_id: payload.providerCustomerId,
      provider_subscription_id: payload.providerSubscriptionId,
      current_period_start: payload.currentPeriodStart,
      current_period_end: payload.currentPeriodEnd,
      cancel_at_period_end: payload.cancelAtPeriodEnd,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    throw new Error(error.message);
  }
  revalidateBillingPaths();
}

export async function syncFromStripeSubscription(
  sub: StripeSubscription,
  hints?: {
    userId?: string | null;
    planId?: string | null;
    billingCycle?: string | null;
  }
): Promise<boolean> {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;
  const firstItem = sub.items?.data?.[0];
  const priceId = firstItem?.price?.id ?? null;
  const interval = firstItem?.price?.recurring?.interval ?? null;

  const existing = await findExistingSubscription({
    userId: hints?.userId ?? sub.metadata?.user_id,
    providerSubscriptionId: sub.id,
    providerCustomerId: customerId,
  });

  const userId = hints?.userId ?? sub.metadata?.user_id ?? existing?.user_id ?? null;
  if (!userId) {
    console.warn("[billing] Unable to resolve user_id for Stripe subscription", sub.id);
    return false;
  }

  const { planId, billingCycle } = await resolvePlanAndCycle({
    metadataPlanId: hints?.planId ?? sub.metadata?.plan_id,
    metadataCycle: hints?.billingCycle ?? sub.metadata?.billing_cycle,
    providerPriceOrPlanId: priceId,
    fallbackInterval: interval,
    existingSub: existing,
  });

  if (!planId) {
    console.warn("[billing] Unable to resolve plan_id for Stripe subscription", sub.id);
    return false;
  }

  await upsertSubscriptionRecord({
    userId,
    planId,
    billingCycle,
    status: mapStripeStatus(sub.status),
    provider: "stripe",
    providerCustomerId: customerId,
    providerSubscriptionId: sub.id,
    currentPeriodStart: unixToIso(sub.current_period_start),
    currentPeriodEnd: unixToIso(sub.current_period_end),
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  });

  return true;
}

export async function syncStripeCheckoutSessionForUser(
  expectedUserId: string,
  sessionId: string
): Promise<{ synced: boolean; error?: string }> {
  try {
    const session = await retrieveStripeCheckoutSession(sessionId);
    const sessionUserId = session.metadata?.user_id ?? session.client_reference_id ?? null;
    if (sessionUserId !== expectedUserId) {
      return { synced: false, error: "Checkout session does not belong to this account." };
    }

    if (
      session.status !== "complete" &&
      session.payment_status !== "paid" &&
      session.payment_status !== "no_payment_required"
    ) {
      return { synced: false };
    }

    let subscription: StripeSubscription | null = null;
    if (session.subscription && typeof session.subscription === "object") {
      subscription = session.subscription;
    } else if (typeof session.subscription === "string") {
      subscription = await retrieveStripeSubscription(session.subscription);
    }

    if (!subscription) {
      return { synced: false };
    }

    const ok = await syncFromStripeSubscription(subscription, {
      userId: expectedUserId,
      planId: session.metadata?.plan_id ?? null,
      billingCycle: session.metadata?.billing_cycle ?? null,
    });
    return { synced: ok };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Failed to verify Stripe checkout session.",
    };
  }
}

export async function syncFromRazorpaySubscription(
  sub: RazorpaySubscription,
  hints?: {
    userId?: string | null;
    planId?: string | null;
    billingCycle?: string | null;
  }
): Promise<boolean> {
  const existing = await findExistingSubscription({
    userId: hints?.userId ?? sub.notes?.user_id,
    providerSubscriptionId: sub.id,
    providerCustomerId: sub.customer_id ?? null,
  });

  const userId = hints?.userId ?? sub.notes?.user_id ?? existing?.user_id ?? null;
  if (!userId) {
    console.warn("[billing] Unable to resolve user_id for Razorpay subscription", sub.id);
    return false;
  }

  const { planId, billingCycle } = await resolvePlanAndCycle({
    metadataPlanId: hints?.planId ?? sub.notes?.plan_id,
    metadataCycle: hints?.billingCycle ?? sub.notes?.billing_cycle,
    providerPriceOrPlanId: sub.plan_id,
    existingSub: existing,
  });

  if (!planId) {
    console.warn("[billing] Unable to resolve plan_id for Razorpay subscription", sub.id);
    return false;
  }

  const mappedStatus = mapRazorpayStatus(sub.status);
  await upsertSubscriptionRecord({
    userId,
    planId,
    billingCycle,
    status: mappedStatus,
    provider: "razorpay",
    providerCustomerId: sub.customer_id ?? existing?.provider_customer_id ?? null,
    providerSubscriptionId: sub.id,
    currentPeriodStart: unixToIso(sub.current_start),
    currentPeriodEnd: unixToIso(sub.current_end ?? sub.charge_at),
    cancelAtPeriodEnd:
      mappedStatus === "canceled" ? false : Boolean(existing?.cancel_at_period_end),
  });

  return true;
}

export async function updateSubscriptionStatusByProviderId(
  providerSubscriptionId: string,
  status: SubscriptionStatus,
  cancelAtPeriodEnd = false
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("subscriptions")
    .update({
      status,
      cancel_at_period_end: cancelAtPeriodEnd,
      updated_at: new Date().toISOString(),
    })
    .eq("provider_subscription_id", providerSubscriptionId);

  if (error) {
    throw new Error(error.message);
  }
  revalidateBillingPaths();
}
