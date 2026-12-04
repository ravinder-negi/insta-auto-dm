-- Backfill keyword and public-reply quotas onto existing plans.

update public.plans
set limits = jsonb_build_object(
  'max_rule_keywords',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 1
    else null
  end,
  'max_rule_excluded_keywords',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 5
    else null
  end,
  'max_rule_public_replies',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 1
    else 3
  end
) || coalesce(limits, '{}'::jsonb);
