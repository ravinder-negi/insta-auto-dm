-- ============================================================
-- Broadcast DMs: send one message to everyone in the 24-hour window.
-- ============================================================

-- ============================================================
-- broadcast_dms
-- One row per send campaign. Sends are queued as scheduled_dms rows.
-- ============================================================
create table public.broadcast_dms (
  id uuid primary key default gen_random_uuid(),

  instagram_account_id uuid not null
    references public.instagram_accounts(id)
    on delete cascade,

  name text not null,
  message text not null,

  -- draft: composed, not yet sent
  -- sending: queued into scheduled_dms, cron will process
  -- sent: all scheduled_dms rows settled
  status text not null default 'draft'
    check (status in ('draft', 'sending', 'sent')),

  -- Snapshot at send time; computed counts come from scheduled_dms join.
  audience_count int not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_broadcast_dms_account
  on public.broadcast_dms(instagram_account_id);

create index idx_broadcast_dms_created
  on public.broadcast_dms(created_at desc);

alter table public.broadcast_dms enable row level security;

create policy "broadcast_dms_select_own"
  on public.broadcast_dms for select
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "broadcast_dms_insert_own"
  on public.broadcast_dms for insert
  to authenticated
  with check (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "broadcast_dms_update_own"
  on public.broadcast_dms for update
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "broadcast_dms_delete_own"
  on public.broadcast_dms for delete
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

-- ============================================================
-- Link scheduled_dms rows back to their broadcast.
-- ============================================================
alter table public.scheduled_dms
  add column broadcast_id uuid
    references public.broadcast_dms(id)
    on delete set null;

create index idx_scheduled_dms_broadcast
  on public.scheduled_dms(broadcast_id)
  where broadcast_id is not null;

-- ============================================================
-- broadcast_audience_count
-- Returns the number of people currently in the 24-hour window
-- for the given account, verifying that the account belongs to
-- the calling user. Called from the compose modal to show a
-- live count before sending.
-- ============================================================
create or replace function public.broadcast_audience_count(
  p_instagram_account_id uuid
)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from public.instagram_messaging_windows w
  join public.instagram_accounts ia on ia.id = w.instagram_account_id
  where w.instagram_account_id = p_instagram_account_id
    and ia.profile_id = auth.uid()
    and w.last_inbound_at > now() - interval '23 hours 50 minutes';
$$;

grant execute on function public.broadcast_audience_count(uuid) to authenticated;

-- ============================================================
-- send_broadcast
-- Queues one scheduled_dms row per eligible recipient and marks
-- the broadcast as 'sending'. Returns the number of recipients
-- queued (0 if no one is in the window right now).
-- ============================================================
create or replace function public.send_broadcast(
  p_broadcast_id uuid
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_broadcast public.broadcast_dms%rowtype;
  v_count int := 0;
begin
  -- Verify ownership.
  select * into v_broadcast
  from public.broadcast_dms
  where id = p_broadcast_id
    and instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    );

  if not found then
    raise exception 'Broadcast not found or access denied';
  end if;

  if v_broadcast.status != 'draft' then
    raise exception 'Broadcast already sent';
  end if;

  -- Queue one send per person currently in the 24-hour window.
  insert into public.scheduled_dms (
    instagram_account_id,
    broadcast_id,
    recipient_ig_id,
    message,
    send_after
  )
  select
    v_broadcast.instagram_account_id,
    p_broadcast_id,
    w.ig_user_id,
    v_broadcast.message,
    now()
  from public.instagram_messaging_windows w
  where w.instagram_account_id = v_broadcast.instagram_account_id
    and w.last_inbound_at > now() - interval '23 hours 50 minutes';

  get diagnostics v_count = row_count;

  update public.broadcast_dms
    set status = 'sending',
        audience_count = v_count,
        updated_at = now()
    where id = p_broadcast_id;

  return v_count;
end;
$$;

grant execute on function public.send_broadcast(uuid) to authenticated;

-- ============================================================
-- Mark broadcasts as 'sent' once all their scheduled_dms settle.
-- Called at the end of reconcile_cron_sends().
-- ============================================================
create or replace function public.settle_broadcast_statuses()
returns void
language sql
security definer
set search_path = public
as $$
  update public.broadcast_dms b
    set status = 'sent', updated_at = now()
    where b.status = 'sending'
      and not exists (
        select 1 from public.scheduled_dms d
        where d.broadcast_id = b.id
          and d.status in ('pending', 'sending')
      );
$$;

revoke execute on function public.settle_broadcast_statuses()
  from public, anon, authenticated;
grant execute on function public.settle_broadcast_statuses()
  to service_role;

-- ============================================================
-- Patch reconcile_cron_sends to call settle_broadcast_statuses.
-- ============================================================
create or replace function public.reconcile_cron_sends()
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  sent record;
  failure text;
begin
  for sent in
    select d.id, d.instagram_account_id, d.sent_at, r as response, r.id as response_id
    from public.scheduled_dms d
    left join net._http_response r on r.id = d.net_request_id
    where d.status = 'sending'
      and (r.id is not null or d.sent_at < now() - interval '15 minutes')
  loop
    failure := case
      when sent.response_id is null then 'No response from Instagram API recorded'
      else public.instagram_send_error(sent.response, sent.instagram_account_id)
    end;

    update public.scheduled_dms
      set status = case when failure is null then 'sent' else 'failed' end,
          error_message = failure
      where id = sent.id;
  end loop;

  -- Settle automation execution rows.
  update public.automation_executions e
    set status = settled.status,
        error_message = settled.error_message,
        updated_at = now()
    from (
      select
        d.automation_execution_id as execution_id,
        case
          when bool_or(d.status in ('failed', 'canceled')) then 'failed'
          else 'sent'
        end as status,
        max(coalesce(d.error_message, 'Canceled: more than 24 hours overdue'))
          filter (where d.status in ('failed', 'canceled')) as error_message
      from public.scheduled_dms d
      join public.automation_executions pending_execution
        on pending_execution.id = d.automation_execution_id
       and pending_execution.status = 'scheduled'
      group by d.automation_execution_id
      having bool_and(d.status in ('sent', 'failed', 'canceled'))
    ) settled
    where e.id = settled.execution_id;

  -- Settle DM flow follow-up errors.
  for sent in
    select s.id, s.instagram_account_id, r as response
    from public.dm_flow_sessions s
    join net._http_response r on r.id = s.followup_request_id
    where s.followup_request_id is not null
      and s.followup_error is null
      and not coalesce(r.status_code between 200 and 299, false)
  loop
    update public.dm_flow_sessions
      set followup_error = public.instagram_send_error(sent.response, sent.instagram_account_id)
      where id = sent.id;
  end loop;

  update public.dm_flow_sessions s
    set followup_request_id = null
    from net._http_response r
    where r.id = s.followup_request_id
      and r.status_code between 200 and 299;

  -- Settle broadcast statuses.
  perform public.settle_broadcast_statuses();
end;
$$;
