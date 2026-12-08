-- Add optional original / compare-at price for showing sale discounts
-- (e.g. strikethrough MRP + % OFF badge) on product cards.
alter table public.products
  add column if not exists compare_at_price numeric(10, 2)
  check (compare_at_price is null or compare_at_price >= 0);
