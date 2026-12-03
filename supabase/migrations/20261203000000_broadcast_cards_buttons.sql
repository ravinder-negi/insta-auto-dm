-- ============================================================
-- Add cards and link buttons support to broadcast_dms.
-- Mirrors automation_rules generic-template payload structure
-- and populates scheduled_dms.message_payload in send_broadcast.
-- ============================================================

alter table public.broadcast_dms
  alter column message set default '',
  add column buttons jsonb not null default '[]'::jsonb,
  add column card_title text,
  add column card_subtitle text,
  add column card_image_url text,
  add column default_action_url text;

-- ============================================================
-- send_broadcast
-- Queues scheduled_dms rows per eligible recipient. When buttons
-- are present, builds Instagram's generic-template message_payload
-- (and queues a leading text message if the copy is longer than
-- 160 chars or paired with an authored card subtitle).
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
  v_buttons jsonb;
  v_buttons_payload jsonb;
  v_message text;
  v_fallback_title text;
  v_subtitle text;
  v_title text;
  v_card_subtitle text;
  v_send_text_separately boolean := false;
  v_break_at int;
  v_split_at int;
  v_element jsonb;
  v_card_payload jsonb;
  v_now timestamptz := now();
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

  v_buttons := coalesce(v_broadcast.buttons, '[]'::jsonb);

  if jsonb_array_length(v_buttons) = 0 then
    -- Plain text broadcast.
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
      v_now
    from public.instagram_messaging_windows w
    where w.instagram_account_id = v_broadcast.instagram_account_id
      and w.last_inbound_at > v_now - interval '23 hours 50 minutes';

    get diagnostics v_count = row_count;
  else
    -- Build up to 3 web_url buttons for Instagram's generic template.
    select jsonb_agg(
      jsonb_build_object(
        'type', 'web_url',
        'url', b->>'url',
        'title', b->>'label'
      )
      order by ord
    )
    into v_buttons_payload
    from jsonb_array_elements(v_buttons) with ordinality as t(b, ord)
    where ord <= 3;

    v_message := trim(coalesce(v_broadcast.message, ''));
    v_fallback_title := coalesce(
      nullif(trim(coalesce(v_broadcast.card_title, '')), ''),
      'Tap the button below 👇'
    );
    v_subtitle := nullif(trim(coalesce(v_broadcast.card_subtitle, '')), '');

    if v_subtitle is not null then
      -- Authored card subtitle: card carries its own title + subtitle;
      -- any accompanying message text is sent as a separate bubble first.
      v_title := left(v_fallback_title, 80);
      v_card_subtitle := left(v_subtitle, 80);
      v_send_text_separately := (v_message != '');
    elsif v_message = '' then
      -- Card-only broadcast without subtitle.
      v_title := left(v_fallback_title, 80);
      v_card_subtitle := null;
      v_send_text_separately := false;
    elsif length(v_message) <= 80 then
      v_title := v_message;
      v_card_subtitle := null;
      v_send_text_separately := false;
    elsif length(v_message) <= 160 then
      -- Split across title (<= 80) and subtitle (<= 80) on whitespace when possible.
      v_break_at := length(left(v_message, 80)) - length(regexp_replace(left(v_message, 80), '^.*\s', ''));
      -- Fallback to last space position via reverse/strpos.
      v_break_at := strpos(reverse(left(v_message, 80)), ' ');
      if v_break_at > 0 and v_break_at < 80 then
        v_split_at := 80 - v_break_at + 1;
        v_title := trim(left(v_message, v_split_at - 1));
        v_card_subtitle := left(trim(substr(v_message, v_split_at + 1)), 80);
      else
        v_title := left(v_message, 79) || '…';
        v_card_subtitle := left(trim(substr(v_message, 80)), 80);
      end if;
      v_send_text_separately := false;
    else
      v_title := left(v_fallback_title, 80);
      v_card_subtitle := null;
      v_send_text_separately := true;
    end if;

    v_element := jsonb_build_object(
      'title', v_title,
      'buttons', v_buttons_payload
    );

    if v_card_subtitle is not null and v_card_subtitle != '' then
      v_element := v_element || jsonb_build_object('subtitle', v_card_subtitle);
    end if;

    if nullif(trim(coalesce(v_broadcast.card_image_url, '')), '') is not null then
      v_element := v_element || jsonb_build_object('image_url', trim(v_broadcast.card_image_url));
    end if;

    if nullif(trim(coalesce(v_broadcast.default_action_url, '')), '') is not null then
      v_element := v_element || jsonb_build_object(
        'default_action',
        jsonb_build_object('type', 'web_url', 'url', trim(v_broadcast.default_action_url))
      );
    end if;

    v_card_payload := jsonb_build_object(
      'attachment',
      jsonb_build_object(
        'type', 'template',
        'payload', jsonb_build_object(
          'template_type', 'generic',
          'elements', jsonb_build_array(v_element)
        )
      )
    );

    if v_send_text_separately then
      insert into public.scheduled_dms (
        instagram_account_id,
        broadcast_id,
        recipient_ig_id,
        message,
        message_payload,
        send_after
      )
      select
        v_broadcast.instagram_account_id,
        p_broadcast_id,
        w.ig_user_id,
        v_message,
        jsonb_build_object('text', v_message),
        v_now
      from public.instagram_messaging_windows w
      where w.instagram_account_id = v_broadcast.instagram_account_id
        and w.last_inbound_at > v_now - interval '23 hours 50 minutes';
    end if;

    insert into public.scheduled_dms (
      instagram_account_id,
      broadcast_id,
      recipient_ig_id,
      message,
      message_payload,
      send_after
    )
    select
      v_broadcast.instagram_account_id,
      p_broadcast_id,
      w.ig_user_id,
      v_title,
      v_card_payload,
      case when v_send_text_separately then v_now + interval '1 millisecond' else v_now end
    from public.instagram_messaging_windows w
    where w.instagram_account_id = v_broadcast.instagram_account_id
      and w.last_inbound_at > v_now - interval '23 hours 50 minutes';

    get diagnostics v_count = row_count;
  end if;

  update public.broadcast_dms
    set status = 'sending',
        audience_count = v_count,
        updated_at = now()
    where id = p_broadcast_id;

  return v_count;
end;
$$;
