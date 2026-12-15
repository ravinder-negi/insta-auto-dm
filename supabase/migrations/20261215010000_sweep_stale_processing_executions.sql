-- ============================================================
-- R4: Sweep automation_executions stuck in 'processing' for
-- more than 10 minutes (e.g. if an edge function invocation
-- crashes or times out) so users aren't permanently blocked by
-- dmRuleRecentlyRan().
-- ============================================================

create or replace function public.sweep_stale_processing_executions()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.automation_executions
  set
    status = 'failed',
    error_message = coalesce(error_message, 'Execution timed out before completing.'),
    updated_at = now()
  where status = 'processing'
    and created_at < now() - interval '10 minutes';
end;
$$;

revoke execute on function public.sweep_stale_processing_executions()
  from public, anon, authenticated;

do $$
begin
  if exists (
    select 1 from cron.job where jobname = 'sweep-stale-processing-executions'
  ) then
    perform cron.unschedule('sweep-stale-processing-executions');
  end if;
end;
$$;

select cron.schedule(
  'sweep-stale-processing-executions',
  '*/5 * * * *',
  $$select public.sweep_stale_processing_executions();$$
);
