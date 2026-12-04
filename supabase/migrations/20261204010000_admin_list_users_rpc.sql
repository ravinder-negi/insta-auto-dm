-- Server-side paginated user search for the admin billing panel.
-- Restricted to service_role only (called after requireAdminPage() / requireAdminUser()).

create or replace function public.admin_list_users(
  search_query text default '',
  page_num integer default 1,
  page_size integer default 100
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
  with filtered as (
    select
      u.id,
      coalesce(u.email, '') as email,
      p.display_name,
      u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    where coalesce(trim(search_query), '') = ''
      or coalesce(u.email, '') ilike '%' || trim(search_query) || '%'
      or coalesce(p.display_name, '') ilike '%' || trim(search_query) || '%'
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

revoke all on function public.admin_list_users(text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_list_users(text, integer, integer) to service_role;
