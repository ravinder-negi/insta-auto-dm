import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getUserBillingContext } from "@/lib/billing/plans";
import { DEFAULT_PLAN_LIMITS } from "@/lib/plans/limits";
import { THEME_COLOR_PRESETS } from "@/features/theme/themeOptions";
import { recordProfileView } from "./actions";
import { CenteredTemplate } from "./_components/templates/CenteredTemplate";
import { NoirTemplate } from "./_components/templates/NoirTemplate";
import { OriginalTemplate } from "./_components/templates/OriginalTemplate";
import type {
  PlanLimits,
  Product,
  Profile,
  ProfileLink,
  ProfileSocial,
  PublicLeadMagnet,
} from "@/types";

async function getPublishedProfile(username: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", username.toLowerCase())
    .eq("is_published", true)
    .maybeSingle<Profile>();

  return data;
}

async function getActiveLinks(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profile_links")
    .select("*")
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .order("position", { ascending: true })
    .returns<ProfileLink[]>();

  return data ?? [];
}

async function getActiveSocials(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profile_socials")
    .select("*")
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .returns<ProfileSocial[]>();

  return data ?? [];
}

async function getActiveLeadMagnets(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("lead_magnets")
    // Never file_url: it's only handed out after an email is submitted.
    .select("id, profile_id, title, description, cover_url, badge_label, cta_label, file_name, position, is_active, created_at, updated_at")
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .order("position", { ascending: true })
    .returns<PublicLeadMagnet[]>();

  return data ?? [];
}

async function getActiveProducts(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("profile_id", profileId)
    .eq("is_active", true)
    .order("position", { ascending: true })
    .returns<Product[]>();

  return data ?? [];
}

type Params = Promise<{ username: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { username } = await params;
  const profile = await getPublishedProfile(username);

  if (!profile) return { title: "Profile not found" };

  const name = profile.display_name || `@${profile.username}`;
  return {
    title: name,
    description: profile.bio ?? undefined,
    openGraph: {
      title: name,
      description: profile.bio ?? undefined,
      images: profile.avatar_url ? [profile.avatar_url] : undefined,
    },
  };
}

function applyPublicPlanLimits(
  profile: Profile,
  links: ProfileLink[],
  socials: ProfileSocial[],
  leadMagnets: PublicLeadMagnet[],
  products: Product[],
  limits: PlanLimits
) {
  const effectiveLinks = !limits.allow_links
    ? []
    : (limits.max_links !== null ? links.slice(0, limits.max_links) : links).map((link) =>
        limits.allow_link_custom_icon
          ? link
          : {
              ...link,
              icon: link.icon === "custom" ? null : link.icon,
              custom_icon_url: null,
            }
      );

  const effectiveSocials = !limits.allow_socials
    ? []
    : limits.max_socials !== null
      ? socials.slice(0, limits.max_socials)
      : socials;

  const effectiveLeadMagnets = !limits.allow_lead_magnets
    ? []
    : limits.max_lead_magnets !== null
      ? leadMagnets.slice(0, limits.max_lead_magnets)
      : leadMagnets;

  const effectiveProducts = !limits.allow_products
    ? []
    : (limits.max_products !== null ? products.slice(0, limits.max_products) : products).map(
        (product) =>
          limits.allow_product_featured ? product : { ...product, is_featured: false }
      );

  const hasPresetColor = Boolean(
    profile.brand_color &&
      (THEME_COLOR_PRESETS as readonly string[]).includes(profile.brand_color.toUpperCase())
  );

  const effectiveProfile: Profile = !limits.allow_theme
    ? {
        ...profile,
        theme_template: "original",
        theme_font: "sans",
        theme_button_style: "rounded",
        theme_layout: "center",
        brand_color: null,
      }
    : {
        ...profile,
        theme_template: limits.allow_theme_templates ? profile.theme_template : "original",
        theme_font: limits.allow_theme_fonts ? profile.theme_font : "sans",
        brand_color:
          limits.allow_custom_brand_color || hasPresetColor ? profile.brand_color : null,
      };

  return {
    profile: effectiveProfile,
    links: effectiveLinks,
    socials: effectiveSocials,
    leadMagnets: effectiveLeadMagnets,
    products: effectiveProducts,
    hideBranding: Boolean(limits.remove_branding),
  };
}

export default async function CreatorProfilePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { username } = await params;
  const profile = await getPublishedProfile(username);

  if (!profile) {
    notFound();
  }

  const [links, socials, leadMagnets, products, query, requestHeaders, viewSupabase, billing] =
    await Promise.all([
      getActiveLinks(profile.id),
      getActiveSocials(profile.id),
      getActiveLeadMagnets(profile.id),
      getActiveProducts(profile.id),
      searchParams,
      headers(),
      createClient(),
      getUserBillingContext(profile.id, createAdminClient()).catch(() => null),
    ]);

  // createClient() reads cookies(), which `after()` can't call — so the
  // client has to be created out here and handed in, not built from scratch
  // inside the callback.
  after(() =>
    recordProfileView(viewSupabase, profile.id, requestHeaders.get("referer"), {
      source: firstParam(query.utm_source),
      medium: firstParam(query.utm_medium),
      campaign: firstParam(query.utm_campaign),
    })
  );

  const limits = billing?.currentPlan.limits ?? DEFAULT_PLAN_LIMITS;
  const templateProps = applyPublicPlanLimits(
    profile,
    links,
    socials,
    leadMagnets,
    products,
    limits
  );

  switch (templateProps.profile.theme_template) {
    case "centered":
      return <CenteredTemplate {...templateProps} />;
    case "noir":
      return <NoirTemplate {...templateProps} />;
    default:
      return <OriginalTemplate {...templateProps} />;
  }
}
