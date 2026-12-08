-- Billing webhook idempotency log and subscription provider lookup indexes.

create index if not exists idx_subscriptions_provider_subscription_id
  on public.subscriptions(provider_subscription_id)
  where provider_subscription_id is not null;

create index if not exists idx_subscriptions_provider_customer_id
  on public.subscriptions(provider_customer_id)
  where provider_customer_id is not null;

create table if not exists public.billing_webhook_events (
  event_id text primary key,
  provider text not null,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.billing_webhook_events enable row level security;

revoke all on table public.billing_webhook_events from public, anon, authenticated;
grant all on table public.billing_webhook_events to service_role;
