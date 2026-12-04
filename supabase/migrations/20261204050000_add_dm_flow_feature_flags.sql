-- Backfill DM Flow inner feature flags and quotas onto existing plans.

update public.plans
set limits = jsonb_build_object(
  'max_flow_keywords',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 1
    else null
  end,
  'max_flow_excluded_keywords',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 5
    else null
  end,
  'max_flow_steps',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 2
    else null
  end,
  'max_flow_public_replies',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 1
    else 3
  end,
  'allow_flow_any_media', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_any_keyword', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_excluded_keywords', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_branching', true,
  'allow_flow_options', true,
  'allow_flow_email_capture', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_buttons', true,
  'allow_flow_attachments', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_followups', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_flow_public_reply', true
) || coalesce(limits, '{}'::jsonb);
