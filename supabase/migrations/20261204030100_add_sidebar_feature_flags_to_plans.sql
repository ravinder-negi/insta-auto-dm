-- Backfill sidebar navigation feature flags onto existing plan rows so admins
-- can toggle every Automation and Link-in-bio section per plan.

update public.plans
set limits = jsonb_build_object(
  'allow_accounts', true,
  'allow_rules', true,
  'allow_flows', true,
  'allow_profile', true,
  'allow_links', true,
  'allow_socials', true,
  'allow_theme', true
) || coalesce(limits, '{}'::jsonb);
