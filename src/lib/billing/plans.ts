import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PLAN_LIMITS,
  UNLIMITED_PLAN_LIMITS,
  normalizePlan,
} from "@/lib/plans/limits";
import { isBillingEnabled } from "./config";
import type { Plan, Subscription } from "@/types";

export const FALLBACK_PLANS: Plan[] = [
  {
    id: "fallback-free",
    slug: "free",
    name: "Free",
    tagline: "For creators getting started with IG automation.",
    monthly_price_cents: 0,
    yearly_price_cents: 0,
    currency: "INR",
    features: [
      "1 Instagram account",
      "Up to 3 active AutoDM rules",
      "500 DMs / month",
      "1 basic DM flow",
      "Link-in-bio links & socials",
      "7-day analytics history",
    ],
    limits: { ...DEFAULT_PLAN_LIMITS },
    is_popular: false,
    is_active: true,
    sort_order: 1,
    provider_monthly_id: null,
    provider_yearly_id: null,
    created_at: "",
    updated_at: "",
  },
  {
    id: "fallback-pro",
    slug: "pro",
    name: "Pro",
    tagline: "For growing creators turning comments into leads.",
    monthly_price_cents: 1900,
    yearly_price_cents: 1500,
    currency: "INR",
    features: [
      "Up to 3 Instagram accounts",
      "Unlimited AutoDM rules",
      "10,000 DMs / month",
      "Unlimited DM flows & CSV export",
      "Broadcast DMs",
      "Lead magnets & Products",
      "Full analytics",
    ],
    limits: {
      max_accounts: 3,
      max_rules: null,
      max_rule_keywords: null,
      max_rule_excluded_keywords: null,
      max_rule_public_replies: 3,
      max_monthly_dms: 10000,
      max_flows: null,
      max_flow_keywords: null,
      max_flow_excluded_keywords: null,
      max_flow_steps: null,
      max_flow_public_replies: 3,
      max_links: null,
      max_socials: null,
      max_lead_magnets: null,
      max_products: null,
      max_posts: null,
      allow_accounts: true,
      allow_post_insights: true,
      allow_rules: true,
      allow_rule_story_reply: true,
      allow_rule_post_share: true,
      allow_rule_dm_keyword: true,
      allow_rule_live_comment: true,
      allow_rule_any_media: true,
      allow_rule_any_keyword: true,
      allow_rule_excluded_keywords: true,
      allow_rule_public_reply: true,
      allow_rule_follow_gate: true,
      allow_rule_email_capture: true,
      allow_rule_buttons: true,
      allow_rule_card: true,
      allow_rule_attachments: true,
      allow_rule_followups: true,
      allow_flows: true,
      allow_flow_any_media: true,
      allow_flow_any_keyword: true,
      allow_flow_excluded_keywords: true,
      allow_flow_branching: true,
      allow_flow_options: true,
      allow_flow_email_capture: true,
      allow_flow_buttons: true,
      allow_flow_attachments: true,
      allow_flow_followups: true,
      allow_flow_public_reply: true,
      allow_broadcasts: true,
      allow_posts: true,
      allow_profile: true,
      allow_links: true,
      allow_link_custom_icon: true,
      allow_socials: true,
      allow_lead_magnets: true,
      allow_products: true,
      allow_product_featured: true,
      allow_theme: true,
      allow_theme_templates: true,
      allow_custom_brand_color: true,
      allow_theme_fonts: true,
      allow_csv_export: true,
      full_analytics: true,
      remove_branding: false,
    },
    is_popular: true,
    is_active: true,
    sort_order: 2,
    provider_monthly_id: null,
    provider_yearly_id: null,
    created_at: "",
    updated_at: "",
  },
  {
    id: "fallback-business",
    slug: "business",
    name: "Business",
    tagline: "For teams and agencies scaling multiple accounts.",
    monthly_price_cents: 4900,
    yearly_price_cents: 3900,
    currency: "INR",
    features: [
      "Up to 10 Instagram accounts",
      "Unlimited AutoDM rules",
      "Unlimited DMs",
      "Unlimited DM flows & CSV export",
      "Broadcasts with priority queue",
      "Remove DMLink branding",
      "Full analytics + priority support",
    ],
    limits: {
      max_accounts: 10,
      max_rules: null,
      max_rule_keywords: null,
      max_rule_excluded_keywords: null,
      max_rule_public_replies: 3,
      max_monthly_dms: null,
      max_flows: null,
      max_flow_keywords: null,
      max_flow_excluded_keywords: null,
      max_flow_steps: null,
      max_flow_public_replies: 3,
      max_links: null,
      max_socials: null,
      max_lead_magnets: null,
      max_products: null,
      max_posts: null,
      allow_accounts: true,
      allow_post_insights: true,
      allow_rules: true,
      allow_rule_story_reply: true,
      allow_rule_post_share: true,
      allow_rule_dm_keyword: true,
      allow_rule_live_comment: true,
      allow_rule_any_media: true,
      allow_rule_any_keyword: true,
      allow_rule_excluded_keywords: true,
      allow_rule_public_reply: true,
      allow_rule_follow_gate: true,
      allow_rule_email_capture: true,
      allow_rule_buttons: true,
      allow_rule_card: true,
      allow_rule_attachments: true,
      allow_rule_followups: true,
      allow_flows: true,
      allow_flow_any_media: true,
      allow_flow_any_keyword: true,
      allow_flow_excluded_keywords: true,
      allow_flow_branching: true,
      allow_flow_options: true,
      allow_flow_email_capture: true,
      allow_flow_buttons: true,
      allow_flow_attachments: true,
      allow_flow_followups: true,
      allow_flow_public_reply: true,
      allow_broadcasts: true,
      allow_posts: true,
      allow_profile: true,
      allow_links: true,
      allow_link_custom_icon: true,
      allow_socials: true,
      allow_lead_magnets: true,
      allow_products: true,
      allow_product_featured: true,
      allow_theme: true,
      allow_theme_templates: true,
      allow_custom_brand_color: true,
      allow_theme_fonts: true,
      allow_csv_export: true,
      full_analytics: true,
      remove_branding: true,
    },
    is_popular: false,
    is_active: true,
    sort_order: 3,
    provider_monthly_id: null,
    provider_yearly_id: null,
    created_at: "",
    updated_at: "",
  },
];

export interface UserBillingContext {
  plans: Plan[];
  subscription: Subscription | null;
  currentPlan: Plan;
}

/**
 * Fetches active plans ordered by `sort_order`, falling back to `FALLBACK_PLANS`
 * if the billing tables haven't been migrated yet or return no active rows.
 */
export async function getActivePlans(client?: SupabaseClient): Promise<{
  plans: Plan[];
  plansError: unknown;
}> {
  const supabase = client ?? (await createClient());
  const { data: plansData, error: plansError } = await supabase
    .from("plans")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  const plans =
    !plansError && plansData && plansData.length > 0
      ? (plansData as Plan[]).map(normalizePlan)
      : FALLBACK_PLANS;

  return { plans, plansError };
}

/** Fetches active plans and the user's subscription, falling back to default tiers
 *  if the billing tables haven't been migrated yet. */
export async function getUserBillingContext(
  userId: string,
  client?: SupabaseClient
): Promise<UserBillingContext> {
  if (!isBillingEnabled) {
    return {
      plans: [],
      subscription: null,
      currentPlan: {
        ...FALLBACK_PLANS[0],
        id: "unlimited",
        slug: "free",
        name: "Free",
        limits: UNLIMITED_PLAN_LIMITS,
      },
    };
  }

  const supabase = client ?? (await createClient());

  const [{ plans, plansError }, { data: subData }] = await Promise.all([
    getActivePlans(supabase),
    supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const subscription = (subData as Subscription | null) ?? null;
  const isEntitledStatus =
    subscription?.status === "active" || subscription?.status === "trialing";

  let currentPlan: Plan | undefined;
  if (subscription && isEntitledStatus) {
    currentPlan = plans.find((p) => p.id === subscription.plan_id);
    if (!currentPlan && !plansError) {
      // If the user's subscribed plan was archived (is_active = false), preserve
      // their grandfathered plan instead of silently dropping them to Free.
      const admin = createAdminClient();
      const { data: archivedPlan } = await admin
        .from("plans")
        .select("*")
        .eq("id", subscription.plan_id)
        .maybeSingle();
      if (archivedPlan) {
        currentPlan = normalizePlan(archivedPlan as Plan);
      }
    }
  }

  const resolvedPlan =
    currentPlan ||
    plans.find((p) => p.slug === "free") ||
    plans[0];

  return {
    plans,
    subscription,
    currentPlan: resolvedPlan,
  };
}
