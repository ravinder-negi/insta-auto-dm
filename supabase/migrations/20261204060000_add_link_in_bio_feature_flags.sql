-- Backfill Link-in-Bio inner feature flags and quotas onto existing plans.

update public.plans
set limits = jsonb_build_object(
  'max_links',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 3
    else null
  end,
  'max_socials',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 3
    else null
  end,
  'max_lead_magnets',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 1
    else null
  end,
  'max_products',
  case
    when slug = 'free' or (monthly_price_cents = 0 and yearly_price_cents = 0) then 3
    else null
  end,
  'allow_link_custom_icon', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_product_featured', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_theme_templates', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_custom_brand_color', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0)),
  'allow_theme_fonts', (slug <> 'free' and (monthly_price_cents > 0 or yearly_price_cents > 0))
) || coalesce(limits, '{}'::jsonb);
