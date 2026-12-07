-- Count queued ('pending' / 'sending') scheduled DMs alongside 'sent' ones
-- so back-to-back broadcasts cannot bypass max_monthly_dms before pg_cron runs.

create or replace function public.check_monthly_dm_quota(
  p_instagram_account_id uuid,
  p_needed integer default 1
)
returns table (
  allowed boolean,
  used_count integer,
  max_limit integer,
  plan_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_account_ids uuid[];
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_exec_count integer := 0;
  v_sched_count integer := 0;
  v_used integer := 0;
  v_max_limit integer := 500;
  v_plan_name text := 'Free';
  v_sub_plan_id uuid;
  v_sub_status text;
  v_limits jsonb;
  v_raw_limit text;
begin
  select ia.profile_id
    into v_profile_id
  from public.instagram_accounts ia
  where ia.id = p_instagram_account_id;

  if v_profile_id is null then
    return query select true, 0, null::integer, 'Free'::text;
    return;
  end if;

  -- Resolve active/trialing subscription plan (or fall back to Free).
  select s.plan_id, s.status
    into v_sub_plan_id, v_sub_status
  from public.subscriptions s
  where s.user_id = v_profile_id
  limit 1;

  if v_sub_plan_id is not null and v_sub_status in ('active', 'trialing') then
    select p.name, p.limits
      into v_plan_name, v_limits
    from public.plans p
    where p.id = v_sub_plan_id;
  end if;

  if v_limits is null then
    select p.name, p.limits
      into v_plan_name, v_limits
    from public.plans p
    where p.slug = 'free'
    limit 1;
  end if;

  v_plan_name := coalesce(v_plan_name, 'Free');
  if v_limits is not null and (v_limits ? 'max_monthly_dms') then
    v_raw_limit := v_limits->>'max_monthly_dms';
    if v_raw_limit is null or v_raw_limit = '' then
      v_max_limit := null;
    else
      v_max_limit := v_raw_limit::integer;
    end if;
  end if;

  select coalesce(array_agg(ia.id), '{}'::uuid[])
    into v_account_ids
  from public.instagram_accounts ia
  where ia.profile_id = v_profile_id;

  if coalesce(array_length(v_account_ids, 1), 0) > 0 then
    select count(*)::integer
      into v_exec_count
    from public.automation_executions ae
    where ae.instagram_account_id = any(v_account_ids)
      and ae.status in ('sent', 'follow_prompt_sent', 'email_prompt_sent')
      and ae.created_at >= v_month_start;

    select count(*)::integer
      into v_sched_count
    from public.scheduled_dms sd
    where sd.instagram_account_id = any(v_account_ids)
      and sd.automation_execution_id is null
      and (
        (sd.status = 'sent' and sd.sent_at >= v_month_start)
        or (sd.status in ('pending', 'sending') and sd.created_at >= v_month_start)
      );
  end if;

  v_used := v_exec_count + v_sched_count;

  if v_max_limit is null then
    return query select true, v_used, null::integer, v_plan_name;
    return;
  end if;

  return query select (v_used + greatest(0, coalesce(p_needed, 1)) <= v_max_limit), v_used, v_max_limit, v_plan_name;
end;
$$;

revoke all on function public.check_monthly_dm_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.check_monthly_dm_quota(uuid, integer) to service_role;
