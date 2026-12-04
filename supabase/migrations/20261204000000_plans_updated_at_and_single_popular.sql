-- Ensure updated_at stays current on plans & subscriptions, and enforce at most one popular plan.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at
  before update on public.plans
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row
  execute function public.set_updated_at();

-- If multiple plans were already marked popular, keep only the first by sort_order.
with ranked_popular as (
  select
    id,
    row_number() over (order by sort_order asc, created_at asc) as rn
  from public.plans
  where is_popular = true
)
update public.plans p
set is_popular = false
from ranked_popular r
where p.id = r.id
  and r.rn > 1;

create unique index if not exists idx_plans_single_popular
  on public.plans(is_popular)
  where is_popular = true;
