-- Add optional cover / thumbnail image for lead magnets, and grant
-- public/authenticated SELECT on `cover_url` (since `lead_magnets` uses
-- column-level grants to keep `file_url` hidden until email submission).
alter table public.lead_magnets
  add column if not exists cover_url text;

grant select (cover_url) on table public.lead_magnets to anon, authenticated;
