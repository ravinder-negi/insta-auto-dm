import type { Plan, PlanLimits } from "@/types";

/** Default limits for a newly created plan in the admin modal, and fallback values
 *  when reading legacy DB rows created before sidebar section toggles existed. */
export const DEFAULT_PLAN_LIMITS: PlanLimits = {
  max_accounts: 1,
  max_rules: 3,
  max_rule_keywords: 1,
  max_rule_excluded_keywords: 5,
  max_rule_public_replies: 1,
  max_monthly_dms: 500,
  max_flows: 1,
  max_flow_keywords: 1,
  max_flow_excluded_keywords: 5,
  max_flow_steps: 2,
  max_flow_public_replies: 1,
  max_links: 3,
  max_socials: 3,
  max_lead_magnets: 1,
  max_products: 3,
  max_posts: null,
  allow_accounts: true,
  allow_post_insights: false,
  allow_rules: true,
  allow_rule_story_reply: false,
  allow_rule_post_share: false,
  allow_rule_dm_keyword: false,
  allow_rule_live_comment: false,
  allow_rule_any_media: false,
  allow_rule_any_keyword: false,
  allow_rule_excluded_keywords: false,
  allow_rule_public_reply: true,
  allow_rule_follow_gate: false,
  allow_rule_email_capture: false,
  allow_rule_buttons: true,
  allow_rule_card: false,
  allow_rule_attachments: false,
  allow_rule_followups: false,
  allow_flows: true,
  allow_flow_any_media: false,
  allow_flow_any_keyword: false,
  allow_flow_excluded_keywords: false,
  allow_flow_branching: true,
  allow_flow_options: true,
  allow_flow_email_capture: false,
  allow_flow_buttons: true,
  allow_flow_attachments: false,
  allow_flow_followups: false,
  allow_flow_public_reply: true,
  allow_broadcasts: false,
  allow_posts: true,
  allow_profile: true,
  allow_links: true,
  allow_link_custom_icon: false,
  allow_socials: true,
  allow_lead_magnets: false,
  allow_products: false,
  allow_product_featured: false,
  allow_theme: true,
  allow_theme_templates: false,
  allow_custom_brand_color: false,
  allow_theme_fonts: false,
  allow_csv_export: false,
  full_analytics: false,
  remove_branding: false,
};

export type PlanFeatureKey =
  | "allow_accounts"
  | "allow_post_insights"
  | "allow_rules"
  | "allow_rule_story_reply"
  | "allow_rule_post_share"
  | "allow_rule_dm_keyword"
  | "allow_rule_live_comment"
  | "allow_rule_any_media"
  | "allow_rule_any_keyword"
  | "allow_rule_excluded_keywords"
  | "allow_rule_public_reply"
  | "allow_rule_follow_gate"
  | "allow_rule_email_capture"
  | "allow_rule_buttons"
  | "allow_rule_card"
  | "allow_rule_attachments"
  | "allow_rule_followups"
  | "allow_flows"
  | "allow_flow_any_media"
  | "allow_flow_any_keyword"
  | "allow_flow_excluded_keywords"
  | "allow_flow_branching"
  | "allow_flow_options"
  | "allow_flow_email_capture"
  | "allow_flow_buttons"
  | "allow_flow_attachments"
  | "allow_flow_followups"
  | "allow_flow_public_reply"
  | "allow_broadcasts"
  | "allow_posts"
  | "allow_profile"
  | "allow_links"
  | "allow_link_custom_icon"
  | "allow_socials"
  | "allow_lead_magnets"
  | "allow_products"
  | "allow_product_featured"
  | "allow_theme"
  | "allow_theme_templates"
  | "allow_custom_brand_color"
  | "allow_theme_fonts"
  | "allow_csv_export"
  | "full_analytics"
  | "remove_branding";

export function clampPublicReplySlots(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_PLAN_LIMITS.max_rule_public_replies;
  }
  return Math.min(20, Math.max(1, Math.round(value)));
}

/** Merges partial/legacy `limits` JSONB with defaults so existing plans keep
 *  core sections enabled until an admin explicitly disables them. */
export function normalizePlanLimits(raw?: Partial<PlanLimits> | null): PlanLimits {
  return {
    max_accounts: raw?.max_accounts === undefined ? DEFAULT_PLAN_LIMITS.max_accounts : raw.max_accounts,
    max_rules: raw?.max_rules === undefined ? DEFAULT_PLAN_LIMITS.max_rules : raw.max_rules,
    max_rule_keywords:
      raw?.max_rule_keywords === undefined
        ? DEFAULT_PLAN_LIMITS.max_rule_keywords
        : raw.max_rule_keywords,
    max_rule_excluded_keywords:
      raw?.max_rule_excluded_keywords === undefined
        ? DEFAULT_PLAN_LIMITS.max_rule_excluded_keywords
        : raw.max_rule_excluded_keywords,
    max_rule_public_replies: clampPublicReplySlots(raw?.max_rule_public_replies),
    max_monthly_dms:
      raw?.max_monthly_dms === undefined ? DEFAULT_PLAN_LIMITS.max_monthly_dms : raw.max_monthly_dms,
    max_flows: raw?.max_flows === undefined ? DEFAULT_PLAN_LIMITS.max_flows : raw.max_flows,
    max_flow_keywords:
      raw?.max_flow_keywords === undefined
        ? DEFAULT_PLAN_LIMITS.max_flow_keywords
        : raw.max_flow_keywords,
    max_flow_excluded_keywords:
      raw?.max_flow_excluded_keywords === undefined
        ? DEFAULT_PLAN_LIMITS.max_flow_excluded_keywords
        : raw.max_flow_excluded_keywords,
    max_flow_steps:
      raw?.max_flow_steps === undefined
        ? DEFAULT_PLAN_LIMITS.max_flow_steps
        : raw.max_flow_steps,
    max_flow_public_replies: clampPublicReplySlots(raw?.max_flow_public_replies),
    max_links: raw?.max_links === undefined ? DEFAULT_PLAN_LIMITS.max_links : raw.max_links,
    max_socials: raw?.max_socials === undefined ? DEFAULT_PLAN_LIMITS.max_socials : raw.max_socials,
    max_lead_magnets:
      raw?.max_lead_magnets === undefined
        ? DEFAULT_PLAN_LIMITS.max_lead_magnets
        : raw.max_lead_magnets,
    max_products:
      raw?.max_products === undefined ? DEFAULT_PLAN_LIMITS.max_products : raw.max_products,
    max_posts:
      raw?.max_posts === undefined ? DEFAULT_PLAN_LIMITS.max_posts : raw.max_posts,
    allow_accounts: raw?.allow_accounts ?? DEFAULT_PLAN_LIMITS.allow_accounts,
    allow_post_insights: raw?.allow_post_insights ?? DEFAULT_PLAN_LIMITS.allow_post_insights,
    allow_rules: raw?.allow_rules ?? DEFAULT_PLAN_LIMITS.allow_rules,
    allow_rule_story_reply:
      raw?.allow_rule_story_reply ?? DEFAULT_PLAN_LIMITS.allow_rule_story_reply,
    allow_rule_post_share:
      raw?.allow_rule_post_share ?? DEFAULT_PLAN_LIMITS.allow_rule_post_share,
    allow_rule_dm_keyword:
      raw?.allow_rule_dm_keyword ?? DEFAULT_PLAN_LIMITS.allow_rule_dm_keyword,
    allow_rule_live_comment:
      raw?.allow_rule_live_comment ?? DEFAULT_PLAN_LIMITS.allow_rule_live_comment,
    allow_rule_any_media:
      raw?.allow_rule_any_media ?? DEFAULT_PLAN_LIMITS.allow_rule_any_media,
    allow_rule_any_keyword:
      raw?.allow_rule_any_keyword ?? DEFAULT_PLAN_LIMITS.allow_rule_any_keyword,
    allow_rule_excluded_keywords:
      raw?.allow_rule_excluded_keywords ?? DEFAULT_PLAN_LIMITS.allow_rule_excluded_keywords,
    allow_rule_public_reply:
      raw?.allow_rule_public_reply ?? DEFAULT_PLAN_LIMITS.allow_rule_public_reply,
    allow_rule_follow_gate:
      raw?.allow_rule_follow_gate ?? DEFAULT_PLAN_LIMITS.allow_rule_follow_gate,
    allow_rule_email_capture:
      raw?.allow_rule_email_capture ?? DEFAULT_PLAN_LIMITS.allow_rule_email_capture,
    allow_rule_buttons: raw?.allow_rule_buttons ?? DEFAULT_PLAN_LIMITS.allow_rule_buttons,
    allow_rule_card: raw?.allow_rule_card ?? DEFAULT_PLAN_LIMITS.allow_rule_card,
    allow_rule_attachments:
      raw?.allow_rule_attachments ?? DEFAULT_PLAN_LIMITS.allow_rule_attachments,
    allow_rule_followups:
      raw?.allow_rule_followups ?? DEFAULT_PLAN_LIMITS.allow_rule_followups,
    allow_flows: raw?.allow_flows ?? DEFAULT_PLAN_LIMITS.allow_flows,
    allow_flow_any_media:
      raw?.allow_flow_any_media ?? DEFAULT_PLAN_LIMITS.allow_flow_any_media,
    allow_flow_any_keyword:
      raw?.allow_flow_any_keyword ?? DEFAULT_PLAN_LIMITS.allow_flow_any_keyword,
    allow_flow_excluded_keywords:
      raw?.allow_flow_excluded_keywords ?? DEFAULT_PLAN_LIMITS.allow_flow_excluded_keywords,
    allow_flow_branching:
      raw?.allow_flow_branching ?? DEFAULT_PLAN_LIMITS.allow_flow_branching,
    allow_flow_options: raw?.allow_flow_options ?? DEFAULT_PLAN_LIMITS.allow_flow_options,
    allow_flow_email_capture:
      raw?.allow_flow_email_capture ?? DEFAULT_PLAN_LIMITS.allow_flow_email_capture,
    allow_flow_buttons: raw?.allow_flow_buttons ?? DEFAULT_PLAN_LIMITS.allow_flow_buttons,
    allow_flow_attachments:
      raw?.allow_flow_attachments ?? DEFAULT_PLAN_LIMITS.allow_flow_attachments,
    allow_flow_followups:
      raw?.allow_flow_followups ?? DEFAULT_PLAN_LIMITS.allow_flow_followups,
    allow_flow_public_reply:
      raw?.allow_flow_public_reply ?? DEFAULT_PLAN_LIMITS.allow_flow_public_reply,
    allow_broadcasts: raw?.allow_broadcasts ?? DEFAULT_PLAN_LIMITS.allow_broadcasts,
    allow_posts: raw?.allow_posts ?? DEFAULT_PLAN_LIMITS.allow_posts,
    allow_profile: raw?.allow_profile ?? DEFAULT_PLAN_LIMITS.allow_profile,
    allow_links: raw?.allow_links ?? DEFAULT_PLAN_LIMITS.allow_links,
    allow_link_custom_icon:
      raw?.allow_link_custom_icon ?? DEFAULT_PLAN_LIMITS.allow_link_custom_icon,
    allow_socials: raw?.allow_socials ?? DEFAULT_PLAN_LIMITS.allow_socials,
    allow_lead_magnets: raw?.allow_lead_magnets ?? DEFAULT_PLAN_LIMITS.allow_lead_magnets,
    allow_products: raw?.allow_products ?? DEFAULT_PLAN_LIMITS.allow_products,
    allow_product_featured:
      raw?.allow_product_featured ?? DEFAULT_PLAN_LIMITS.allow_product_featured,
    allow_theme: raw?.allow_theme ?? DEFAULT_PLAN_LIMITS.allow_theme,
    allow_theme_templates:
      raw?.allow_theme_templates ?? DEFAULT_PLAN_LIMITS.allow_theme_templates,
    allow_custom_brand_color:
      raw?.allow_custom_brand_color ?? DEFAULT_PLAN_LIMITS.allow_custom_brand_color,
    allow_theme_fonts: raw?.allow_theme_fonts ?? DEFAULT_PLAN_LIMITS.allow_theme_fonts,
    allow_csv_export: raw?.allow_csv_export ?? DEFAULT_PLAN_LIMITS.allow_csv_export,
    full_analytics: raw?.full_analytics ?? DEFAULT_PLAN_LIMITS.full_analytics,
    remove_branding: raw?.remove_branding ?? DEFAULT_PLAN_LIMITS.remove_branding,
  };
}

export function normalizePlan(plan: Plan): Plan {
  return {
    ...plan,
    limits: normalizePlanLimits(plan.limits),
  };
}

/** Unlimited limits used when billing/plans are disabled globally. */
export const UNLIMITED_PLAN_LIMITS: PlanLimits = Object.fromEntries(
  Object.entries(DEFAULT_PLAN_LIMITS).map(([key, value]) => {
    if (typeof value === "boolean") return [key, true];
    if (key === "max_rule_public_replies" || key === "max_flow_public_replies") {
      return [key, 20];
    }
    return [key, null];
  })
) as PlanLimits;
