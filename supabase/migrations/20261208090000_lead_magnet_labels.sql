-- Add optional custom badge label (replaces "Free resource") and custom
-- button label (replaces "Get it free" / "Download now") on lead magnets.
alter table public.lead_magnets
  add column if not exists badge_label text,
  add column if not exists cta_label text;

grant select (badge_label, cta_label) on table public.lead_magnets to anon, authenticated;
