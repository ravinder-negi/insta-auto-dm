import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { BillingCycle, Plan } from "@/types";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export interface RazorpayPlan {
  id: string;
}

export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  customer_id?: string | null;
  status: string;
  short_url?: string | null;
  current_start?: number | null;
  current_end?: number | null;
  charge_at?: number | null;
  notes?: Record<string, string>;
}

export interface RazorpayWebhookPayload {
  event: string;
  payload?: {
    subscription?: {
      entity?: RazorpaySubscription;
    };
    payment?: {
      entity?: {
        id?: string;
        subscription_id?: string;
      };
    };
  };
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured.");
  }
  return { keyId, keySecret };
}

async function razorpayRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
  } = {}
): Promise<T> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const method = options.method ?? "GET";

  const response = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    body: method === "POST" && options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: { description?: string } })
    | null;

  if (!response.ok || !data) {
    const message = data?.error?.description || `Razorpay request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

/**
 * Creates a Razorpay Subscription for the selected plan & cycle and returns its hosted checkout URL.
 * Uses `provider_monthly_id` / `provider_yearly_id` when configured, or creates a Razorpay Plan on demand.
 */
export async function createRazorpaySubscriptionCheckout({
  userId,
  userEmail,
  plan,
  billingCycle,
}: {
  userId: string;
  userEmail: string | null;
  plan: Plan;
  billingCycle: BillingCycle;
}): Promise<RazorpaySubscription> {
  let razorpayPlanId =
    (billingCycle === "yearly" ? plan.provider_yearly_id : plan.provider_monthly_id)?.trim() || "";

  if (!razorpayPlanId) {
    const unitAmount =
      billingCycle === "yearly"
        ? Math.round(plan.yearly_price_cents * 12)
        : Math.round(plan.monthly_price_cents);

    const createdPlan = await razorpayRequest<RazorpayPlan>("/plans", {
      method: "POST",
      body: {
        period: billingCycle === "yearly" ? "yearly" : "monthly",
        interval: 1,
        item: {
          name: `DMLink ${plan.name} (${billingCycle})`,
          amount: unitAmount,
          currency: (plan.currency || "INR").toUpperCase(),
          description: plan.tagline || `${plan.name} subscription`,
        },
        notes: {
          dmlink_plan_id: plan.id,
          billing_cycle: billingCycle,
        },
      },
    });
    razorpayPlanId = createdPlan.id;
  }

  return razorpayRequest<RazorpaySubscription>("/subscriptions", {
    method: "POST",
    body: {
      plan_id: razorpayPlanId,
      total_count: billingCycle === "yearly" ? 10 : 120,
      customer_notify: 1,
      notes: {
        user_id: userId,
        plan_id: plan.id,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
        ...(userEmail ? { email: userEmail } : {}),
      },
    },
  });
}

export async function fetchRazorpaySubscription(
  subscriptionId: string
): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}`
  );
}

export async function cancelRazorpaySubscription(
  subscriptionId: string,
  cancelAtCycleEnd = true
): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: "POST",
      body: {
        cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
      },
    }
  );
}

/**
 * Verifies a Razorpay webhook `x-razorpay-signature` header against the raw request body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string
): RazorpayWebhookPayload | null {
  const expectedHex = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");

  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
    if (!parsed || typeof parsed.event !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}
