-- Billing plans and user subscriptions schema.
-- Admin access reuses the existing `public.admin_users` allowlist table.

-- ============================================================
-- plans
-- ============================================================
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  yearly_price_cents integer not null default 0 check (yearly_price_cents >= 0),
  currency text not null default 'USD',
  features jsonb not null default '[]'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  is_popular boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  provider_monthly_id text,
  provider_yearly_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_plans_active_sort
  on public.plans(is_active, sort_order);

alter table public.plans enable row level security;

create policy "plans_select_active"
  on public.plans for select
  to anon, authenticated
  using (is_active = true);

create policy "plans_select_admin"
  on public.plans for select
  to authenticated
  using (exists (select 1 from public.admin_users where id = auth.uid()));

create policy "plans_insert_admin"
  on public.plans for insert
  to authenticated
  with check (exists (select 1 from public.admin_users where id = auth.uid()));

create policy "plans_update_admin"
  on public.plans for update
  to authenticated
  using (exists (select 1 from public.admin_users where id = auth.uid()))
  with check (exists (select 1 from public.admin_users where id = auth.uid()));

create policy "plans_delete_admin"
  on public.plans for delete
  to authenticated
  using (exists (select 1 from public.admin_users where id = auth.uid()));

grant select on table public.plans to anon, authenticated;
grant insert, update, delete on table public.plans to authenticated;
grant all on table public.plans to service_role;

-- ============================================================
-- subscriptions
-- One subscription row per user (free users may have no row or a free row).
-- ============================================================
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique
    references public.profiles(id)
    on delete cascade,
  plan_id uuid not null
    references public.plans(id)
    on delete restrict,
  billing_cycle text not null default 'monthly'
    check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'active'
    check (status in ('active', 'trialing', 'past_due', 'canceled')),
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_subscriptions_plan
  on public.subscriptions(plan_id);

create index idx_subscriptions_status
  on public.subscriptions(status);

alter table public.subscriptions enable row level security;

create policy "subscriptions_select_own"
  on public.subscriptions for select
  to authenticated
  using (user_id = auth.uid());

create policy "subscriptions_admin_all"
  on public.subscriptions for all
  to authenticated
  using (exists (select 1 from public.admin_users where id = auth.uid()))
  with check (exists (select 1 from public.admin_users where id = auth.uid()));

grant select on table public.subscriptions to authenticated;
grant all on table public.subscriptions to service_role;

-- ============================================================
-- Seed default plans (Free, Pro, Business)
-- ============================================================
insert into public.plans (
  slug,
  name,
  tagline,
  monthly_price_cents,
  yearly_price_cents,
  currency,
  features,
  limits,
  is_popular,
  is_active,
  sort_order
) values
(
  'free',
  'Free',
  'For creators getting started with IG automation.',
  0,
  0,
  'USD',
  '[
    "1 Instagram account",
    "Up to 3 active AutoDM rules",
    "500 DMs / month",
    "1 basic DM flow",
    "Link-in-bio links & socials",
    "7-day analytics history"
  ]'::jsonb,
  '{
    "max_accounts": 1,
    "max_rules": 3,
    "max_monthly_dms": 500,
    "max_flows": 1,
    "allow_broadcasts": false,
    "allow_lead_magnets": false,
    "allow_products": false,
    "allow_csv_export": false,
    "full_analytics": false,
    "remove_branding": false
  }'::jsonb,
  false,
  true,
  1
),
(
  'pro',
  'Pro',
  'For growing creators turning comments into leads.',
  1900,
  1500,
  'USD',
  '[
    "Up to 3 Instagram accounts",
    "Unlimited AutoDM rules",
    "10,000 DMs / month",
    "Unlimited DM flows & CSV export",
    "Broadcast DMs",
    "Lead magnets & Products",
    "Full analytics"
  ]'::jsonb,
  '{
    "max_accounts": 3,
    "max_rules": null,
    "max_monthly_dms": 10000,
    "max_flows": null,
    "allow_broadcasts": true,
    "allow_lead_magnets": true,
    "allow_products": true,
    "allow_csv_export": true,
    "full_analytics": true,
    "remove_branding": false
  }'::jsonb,
  true,
  true,
  2
),
(
  'business',
  'Business',
  'For teams and agencies scaling multiple accounts.',
  4900,
  3900,
  'USD',
  '[
    "Up to 10 Instagram accounts",
    "Unlimited AutoDM rules",
    "Unlimited DMs",
    "Unlimited DM flows & CSV export",
    "Broadcasts with priority queue",
    "Remove DMLink branding",
    "Full analytics + priority support"
  ]'::jsonb,
  '{
    "max_accounts": 10,
    "max_rules": null,
    "max_monthly_dms": null,
    "max_flows": null,
    "allow_broadcasts": true,
    "allow_lead_magnets": true,
    "allow_products": true,
    "allow_csv_export": true,
    "full_analytics": true,
    "remove_branding": true
  }'::jsonb,
  false,
  true,
  3
)
on conflict (slug) do nothing;
