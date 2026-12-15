-- ============================================================
-- SEC5: Enforce length bounds on public insert tables so direct
-- PostgREST inserts cannot store unbounded payloads.
-- ============================================================

alter table public.contact_messages
  add constraint contact_messages_name_len
    check (char_length(btrim(name)) between 1 and 120),
  add constraint contact_messages_email_len
    check (char_length(btrim(email)) between 3 and 254),
  add constraint contact_messages_phone_len
    check (char_length(btrim(phone)) between 1 and 40),
  add constraint contact_messages_message_len
    check (char_length(btrim(message)) between 1 and 4000);

alter table public.profile_views
  add constraint profile_views_referrer_len
    check (referrer is null or char_length(referrer) <= 500),
  add constraint profile_views_utm_source_len
    check (utm_source is null or char_length(utm_source) <= 120),
  add constraint profile_views_utm_medium_len
    check (utm_medium is null or char_length(utm_medium) <= 120),
  add constraint profile_views_utm_campaign_len
    check (utm_campaign is null or char_length(utm_campaign) <= 120);

alter table public.link_clicks
  add constraint link_clicks_referrer_len
    check (referrer is null or char_length(referrer) <= 500);
