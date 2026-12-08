-- Add optional custom CTA button label for product cards (defaults to "View product" in UI when null).
alter table public.products
  add column if not exists cta_label text;
