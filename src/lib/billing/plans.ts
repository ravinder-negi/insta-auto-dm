import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Plan, Subscription } from "@/types";

export const FALLBACK_PLANS: Plan[] = [
  {
    id: "fallback-free",
    slug: "free",
    name: "Free",
    tagline: "For creators getting started with IG automation.",
    monthly_price_cents: 0,
    yearly_price_cents: 0,
    currency: "USD",
    features: [
      "1 Instagram account",
      "Up to 3 active AutoDM rules",
      "500 DMs / month",
      "1 basic DM flow",
      "Link-in-bio links & socials",
      "7-day analytics history",
    ],
    limits: {
      max_accounts: 1,
      max_rules: 3,
      max_monthly_dms: 500,
      max_flows: 1,
      allow_broadcasts: false,
      allow_lead_magnets: false,
      allow_products: false,
      allow_csv_export: false,
      full_analytics: false,
      remove_branding: false,
    },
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
    currency: "USD",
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
      max_monthly_dms: 10000,
      max_flows: null,
      allow_broadcasts: true,
      allow_lead_magnets: true,
      allow_products: true,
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
    currency: "USD",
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
      max_monthly_dms: null,
      max_flows: null,
      allow_broadcasts: true,
      allow_lead_magnets: true,
      allow_products: true,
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

/** Fetches active plans and the user's subscription, falling back to default tiers
 *  if the billing tables haven't been migrated yet. */
export async function getUserBillingContext(
  userId: string,
  client?: SupabaseClient
): Promise<UserBillingContext> {
  const supabase = client ?? (await createClient());

  const [{ data: plansData, error: plansError }, { data: subData }] = await Promise.all([
    supabase
      .from("plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const plans =
    !plansError && plansData && plansData.length > 0
      ? (plansData as Plan[])
      : FALLBACK_PLANS;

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
        currentPlan = archivedPlan as Plan;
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
