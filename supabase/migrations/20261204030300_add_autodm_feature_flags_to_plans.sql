-- Backfill AutoDM inner feature flags onto existing plan rows
-- (false on free/0-price tiers, true on paid tiers).

update public.plans
set limits = jsonb_build_object(
  'allow_rule_story_reply', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_post_share', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_dm_keyword', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_live_comment', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_any_media', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_any_keyword', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_excluded_keywords', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_public_reply', true,
  'allow_rule_follow_gate', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_email_capture', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_buttons', true,
  'allow_rule_card', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_attachments', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_rule_followups', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0))
) || coalesce(limits, '{}'::jsonb);
