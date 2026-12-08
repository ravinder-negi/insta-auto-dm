-- Add optional out-of-stock / sold-out flag so creators can keep a product
-- visible on their public shop with a "Sold Out" badge and disabled CTA.
alter table public.products
  add column if not exists is_sold_out boolean not null default false;
