-- Re-apply the fix for public.delete_instagram_account_data so the live
-- remote function no longer references the dropped public.webhook_debug_events table.

create or replace function public.delete_instagram_account_data(account_ids uuid[])
returns integer
language plpgsql
set search_path = public
as $$
declare
  deleted integer;
begin
  delete from public.webhook_events where instagram_account_id = any(account_ids);
  delete from public.automation_executions where instagram_account_id = any(account_ids);

  delete from public.instagram_accounts where id = any(account_ids);
  get diagnostics deleted = row_count;

  return deleted;
end;
$$;

revoke execute on function public.delete_instagram_account_data(uuid[])
  from public, anon, authenticated;
grant execute on function public.delete_instagram_account_data(uuid[])
  to service_role;
