/** Formats a product price with its ISO currency code, or returns null when unset. */
export function formatProductPrice(price: number | null, currency: string): string | null {
  if (price === null) return null;
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(price);
}

/** Returns the rounded discount percentage (1-99+) when `compareAtPrice > price`, else null. */
export function getDiscountPercent(
  price: number | null,
  compareAtPrice: number | null
): number | null {
  if (price === null || compareAtPrice === null) return null;
  if (compareAtPrice <= price || compareAtPrice <= 0) return null;
  const pct = Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
  return pct >= 1 ? pct : null;
}
