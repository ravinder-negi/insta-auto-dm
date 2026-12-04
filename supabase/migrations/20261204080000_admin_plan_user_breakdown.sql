-- Per-plan user breakdown RPC and optional plan filter on admin_list_users.
-- Restricted to service_role only (called after requireAdminPage() / requireAdminUser()).

create or replace function public.admin_plan_usage_summary()
returns table (
  plan_id uuid,
  active_users bigint,
  trialing_users bigint,
  sub_rows bigint,
  total_users bigint
)
language sql
security definer
set search_path = ''
as $$
  with fallback_plan as (
    select coalesce(
      (select id from public.plans where slug = 'free' limit 1),
      (select id from public.plans where is_active = true order by sort_order asc limit 1),
      (select id from public.plans order by sort_order asc limit 1)
    ) as id
  ),
  all_users as (
    select
      u.id,
      case
        when s.plan_id is not null and s.status in ('active', 'trialing') then s.plan_id
        else (select id from fallback_plan)
      end as effective_plan_id,
      s.status as sub_status
    from auth.users u
    left join public.subscriptions s on s.user_id = u.id
  ),
  tot as (
    select count(*)::bigint as total_users from all_users
  )
  select
    p.id as plan_id,
    count(au.id) filter (where au.effective_plan_id = p.id)::bigint as active_users,
    count(au.id) filter (where au.effective_plan_id = p.id and au.sub_status = 'trialing')::bigint as trialing_users,
    (select count(*)::bigint from public.subscriptions sub where sub.plan_id = p.id) as sub_rows,
    (select total_users from tot) as total_users
  from public.plans p
  cross join tot
  left join all_users au on au.effective_plan_id = p.id
  group by p.id, tot.total_users;
$$;

revoke all on function public.admin_plan_usage_summary() from public, anon, authenticated;
grant execute on function public.admin_plan_usage_summary() to service_role;

drop function if exists public.admin_list_users(text, integer, integer);

create or replace function public.admin_list_users(
  search_query text default '',
  page_num integer default 1,
  page_size integer default 100,
  filter_plan_id uuid default null
)
returns table (
  id uuid,
  email text,
  display_name text,
  total_count bigint
)
language sql
security definer
set search_path = ''
as $$
  with fallback_plan as (
    select coalesce(
      (select id from public.plans where slug = 'free' limit 1),
      (select id from public.plans where is_active = true order by sort_order asc limit 1),
      (select id from public.plans order by sort_order asc limit 1)
    ) as id
  ),
  filtered as (
    select
      u.id,
      coalesce(u.email, '') as email,
      p.display_name,
      u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.subscriptions s on s.user_id = u.id
    where (
      coalesce(trim(search_query), '') = ''
      or coalesce(u.email, '') ilike '%' || trim(search_query) || '%'
      or coalesce(p.display_name, '') ilike '%' || trim(search_query) || '%'
    )
    and (
      filter_plan_id is null
      or (
        case
          when s.plan_id is not null and s.status in ('active', 'trialing') then s.plan_id
          else (select id from fallback_plan)
        end
      ) = filter_plan_id
    )
  )
  select
    f.id,
    f.email,
    f.display_name,
    count(*) over() as total_count
  from filtered f
  order by f.created_at desc
  limit greatest(1, least(page_size, 100))
  offset (greatest(1, page_num) - 1) * greatest(1, least(page_size, 100));
$$;

revoke all on function public.admin_list_users(text, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.admin_list_users(text, integer, integer, uuid) to service_role;
