-- Backfill allow_posts and max_posts onto existing plans (free/unlimited by default)
update public.plans
set limits = jsonb_build_object(
  'allow_posts', true,
  'max_posts', null
) || coalesce(limits, '{}'::jsonb);
