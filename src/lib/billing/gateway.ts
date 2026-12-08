import "server-only";
import type { Plan } from "@/types";

export type BillingProviderName = "stripe" | "razorpay";

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

/**
 * Resolves which payment gateway should handle checkout for the given plan.
 * Honors explicit `BILLING_PROVIDER`, then plan provider ID prefixes (`price_` vs `plan_`),
 * then currency (`INR` -> Razorpay when configured), and finally whichever gateway is configured.
 */
export function resolveBillingProvider(
  plan?: Pick<Plan, "currency" | "provider_monthly_id" | "provider_yearly_id">
): BillingProviderName | null {
  const configured = process.env.BILLING_PROVIDER?.trim().toLowerCase();
  if (configured === "stripe") {
    return isStripeConfigured() ? "stripe" : null;
  }
  if (configured === "razorpay") {
    return isRazorpayConfigured() ? "razorpay" : null;
  }

  const providerIds = [plan?.provider_monthly_id, plan?.provider_yearly_id].filter(
    (v): v is string => Boolean(v && v.trim())
  );
  if (providerIds.some((id) => id.startsWith("plan_")) && isRazorpayConfigured()) {
    return "razorpay";
  }
  if (providerIds.some((id) => id.startsWith("price_")) && isStripeConfigured()) {
    return "stripe";
  }

  if (plan?.currency?.toUpperCase() === "INR" && isRazorpayConfigured()) {
    return "razorpay";
  }
  if (isStripeConfigured()) return "stripe";
  if (isRazorpayConfigured()) return "razorpay";
  return null;
}

/**
 * Resolves the public origin for checkout success/cancel and portal return URLs.
 */
export function resolveAppOrigin(request: Request): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) {
    return `${forwardedProto || "https"}://${forwardedHost}`;
  }

  return new URL(request.url).origin;
}
