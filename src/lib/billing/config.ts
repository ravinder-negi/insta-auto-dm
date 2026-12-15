/**
 * Global switch for plans & billing UI/enforcement.
 * Set NEXT_PUBLIC_BILLING_ENABLED=true in env to enable pricing, upgrade prompts,
 * checkout/portal endpoints, and plan limits. Defaults to false when unset.
 */
export const isBillingEnabled =
  process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
