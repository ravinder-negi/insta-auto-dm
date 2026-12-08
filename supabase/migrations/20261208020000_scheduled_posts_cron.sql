-- ============================================================
-- Automatic scheduled post publisher via pg_cron -> Edge Function.
--
-- Checks locally in Postgres first so it makes ZERO Edge Function calls
-- when no scheduled posts are due.
-- Reuses Vault secrets:
--   - project_url
--   - publish_posts_cron_secret (falls back to token_refresh_cron_secret)
-- ============================================================

create or replace function public.invoke_scheduled_posts_publisher()
returns void
language plpgsql
security definer
set search_path = public, net, vault
as $$
declare
  project_url text;
  cron_secret text;
begin
  if not exists (
    select 1
    from public.scheduled_posts
    where status = 'scheduled'
      and scheduled_at <= now()
  ) then
    return;
  end if;

  select decrypted_secret into project_url
    from vault.decrypted_secrets where name = 'project_url';

  select decrypted_secret into cron_secret
    from vault.decrypted_secrets
    where name in ('publish_posts_cron_secret', 'token_refresh_cron_secret')
    order by case name when 'publish_posts_cron_secret' then 1 else 2 end
    limit 1;

  if project_url is null or cron_secret is null then
    raise warning 'Scheduled posts publisher skipped: project_url or cron_secret missing from Vault';
    return;
  end if;

  perform net.http_post(
    url := rtrim(project_url, '/') || '/functions/v1/publish-scheduled-posts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

revoke execute on function public.invoke_scheduled_posts_publisher()
  from public, anon, authenticated;

select cron.schedule(
  'publish-scheduled-posts',
  '* * * * *',
  $$select public.invoke_scheduled_posts_publisher();$$
);
