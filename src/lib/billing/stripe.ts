import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { BillingCycle, Plan } from "@/types";

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const SIGNATURE_TOLERANCE_SECONDS = 300;

export interface StripeCheckoutSession {
  id: string;
  url: string | null;
  status: string | null;
  payment_status: string | null;
  mode: string | null;
  customer: string | { id: string } | null;
  subscription: string | StripeSubscription | null;
  client_reference_id: string | null;
  metadata?: Record<string, string>;
}

export interface StripeSubscriptionItem {
  price?: {
    id?: string;
    recurring?: {
      interval?: string;
    };
  };
}

export interface StripeSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string>;
  items?: {
    data?: StripeSubscriptionItem[];
  };
}

export interface StripeBillingPortalSession {
  id: string;
  url: string;
}

export interface StripeEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}

function getStripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }
  return key;
}

function appendFormValue(params: URLSearchParams, prefix: string, value: unknown) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      appendFormValue(params, `${prefix}[${index}]`, item);
    });
    return;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      appendFormValue(params, `${prefix}[${k}]`, v);
    }
    return;
  }
  params.append(prefix, String(value));
}

function encodeStripeForm(payload: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(payload)) {
    appendFormValue(params, key, value);
  }
  return params.toString();
}

async function stripeRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
  } = {}
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${getStripeSecretKey()}`,
  };

  let encodedBody: string | undefined;
  if (method === "POST" && options.body) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    encodedBody = encodeStripeForm(options.body);
  }

  const response = await fetch(`${STRIPE_API_BASE}${path}`, {
    method,
    headers,
    body: encodedBody,
    cache: "no-store",
  });

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;

  if (!response.ok || !data) {
    const message = data?.error?.message || `Stripe request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

/**
 * Creates a Stripe Checkout Session in subscription mode for the selected plan & cycle.
 */
export async function createStripeCheckoutSession({
  userId,
  userEmail,
  plan,
  billingCycle,
  customerId,
  successUrl,
  cancelUrl,
}: {
  userId: string;
  userEmail: string | null;
  plan: Plan;
  billingCycle: BillingCycle;
  customerId: string | null;
  successUrl: string;
  cancelUrl: string;
}): Promise<StripeCheckoutSession> {
  const configuredPriceId =
    billingCycle === "yearly" ? plan.provider_yearly_id : plan.provider_monthly_id;

  const lineItem = configuredPriceId?.trim()
    ? { price: configuredPriceId.trim(), quantity: 1 }
    : {
        price_data: {
          currency: (plan.currency || "USD").toLowerCase(),
          unit_amount:
            billingCycle === "yearly"
              ? Math.round(plan.yearly_price_cents * 12)
              : Math.round(plan.monthly_price_cents),
          recurring: {
            interval: billingCycle === "yearly" ? "year" : "month",
          },
          product_data: {
            name: `DMLink ${plan.name}`,
            ...(plan.tagline ? { description: plan.tagline } : {}),
          },
        },
        quantity: 1,
      };

  const metadata = {
    user_id: userId,
    plan_id: plan.id,
    plan_slug: plan.slug,
    billing_cycle: billingCycle,
  };

  return stripeRequest<StripeCheckoutSession>("/checkout/sessions", {
    method: "POST",
    body: {
      mode: "subscription",
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: userId,
      ...(customerId ? { customer: customerId } : userEmail ? { customer_email: userEmail } : {}),
      allow_promotion_codes: true,
      line_items: [lineItem],
      metadata,
      subscription_data: {
        metadata,
      },
    },
  });
}

/**
 * Creates a Stripe Billing Portal session so users can manage payment methods,
 * switch plans, view invoices, or cancel their subscription.
 */
export async function createStripePortalSession({
  customerId,
  returnUrl,
}: {
  customerId: string;
  returnUrl: string;
}): Promise<StripeBillingPortalSession> {
  const configurationId = process.env.STRIPE_PORTAL_CONFIGURATION_ID?.trim();
  return stripeRequest<StripeBillingPortalSession>("/billing_portal/sessions", {
    method: "POST",
    body: {
      customer: customerId,
      return_url: returnUrl,
      ...(configurationId ? { configuration: configurationId } : {}),
    },
  });
}

export async function retrieveStripeCheckoutSession(
  sessionId: string
): Promise<StripeCheckoutSession> {
  const encoded = encodeURIComponent(sessionId);
  return stripeRequest<StripeCheckoutSession>(
    `/checkout/sessions/${encoded}?expand[]=subscription`
  );
}

export async function retrieveStripeSubscription(
  subscriptionId: string
): Promise<StripeSubscription> {
  return stripeRequest<StripeSubscription>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}`
  );
}

/**
 * Verifies a Stripe webhook `stripe-signature` header against the raw request body.
 * Returns the parsed Stripe event if valid, or null otherwise.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string
): StripeEvent | null {
  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestamp: string | null = null;
  const signatures: string[] = [];

  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex);
    const value = part.slice(eqIndex + 1);
    if (key === "t") {
      timestamp = value;
    } else if (key === "v1" && value) {
      signatures.push(value);
    }
  }

  if (!timestamp || signatures.length === 0) return null;
  const parsedTimestamp = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(parsedTimestamp)) return null;

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - parsedTimestamp);
  if (ageSeconds > SIGNATURE_TOLERANCE_SECONDS) return null;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expectedHex = createHmac("sha256", webhookSecret).update(signedPayload).digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  const matched = signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, "utf8");
    return sigBuf.length === expectedBuf.length && timingSafeEqual(sigBuf, expectedBuf);
  });

  if (!matched) return null;

  try {
    const event = JSON.parse(rawBody) as StripeEvent;
    if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
      return null;
    }
    return event;
  } catch {
    return null;
  }
}
