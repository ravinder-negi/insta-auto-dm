-- Backfill allow_post_insights onto existing plan rows (false on free/0-price tiers, true on paid tiers).

update public.plans
set limits = jsonb_build_object(
  'allow_post_insights',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then false
    else true
  end
) || coalesce(limits, '{}'::jsonb)
where not (coalesce(limits, '{}'::jsonb) ? 'allow_post_insights');
