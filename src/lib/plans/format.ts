import type { Plan } from "@/types";

/**
 * Formats integer cents (or paise) into a human-readable currency string.
 */
export function formatPlanPrice(cents: number, currency: string): string {
  const symbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const amount = cents / 100;
  return `${symbol}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

/**
 * Computes the yearly savings pill label (e.g. "Save 20%" or "Save up to 25%")
 * across paid plans.
 */
export function getYearlyDiscountLabel(plans: Plan[]): string | null {
  const discounts = plans
    .filter((p) => p.monthly_price_cents > 0 && p.yearly_price_cents < p.monthly_price_cents)
    .map((p) =>
      Math.round(((p.monthly_price_cents - p.yearly_price_cents) / p.monthly_price_cents) * 100)
    )
    .filter((pct) => pct > 0);

  if (discounts.length === 0) return null;
  const minPct = Math.min(...discounts);
  const maxPct = Math.max(...discounts);
  return minPct === maxPct ? `Save ${maxPct}%` : `Save up to ${maxPct}%`;
}
