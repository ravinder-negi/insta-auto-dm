import "server-only";

import { headers } from "next/headers";
import { COMPANY } from "@/lib/company";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { createClient } from "@/lib/supabase/server";
import type { LinkInBioOptions } from "@/types";

const HTTPS_PREFIX = /^https:\/\//i;

function resolveHttpsOrigin(host: string | null): string {
  if (!host || host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
    return COMPANY.website;
  }
  return `https://${host}`;
}

/**
 * Fetches the signed-in user's active Link-in-Bio items (bio page, links,
 * products, and lead magnets) so AutoDM and DM Flow wizards can offer
 * one-click picking without leaving the form.
 */
export async function getLinkInBioOptions(): Promise<LinkInBioOptions> {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);

  if (!user) {
    return { bioPageUrl: null, links: [], products: [], leadMagnets: [] };
  }

  const [requestHeaders, { data: profile }, { data: links }, { data: products }, { data: leadMagnets }] =
    await Promise.all([
      headers(),
      supabase
        .from("profiles")
        .select("username, is_published")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("profile_links")
        .select("id, title, subtitle, url")
        .eq("profile_id", user.id)
        .eq("is_active", true)
        .order("position", { ascending: true }),
      supabase
        .from("products")
        .select("id, name, description, image_url, product_url")
        .eq("profile_id", user.id)
        .eq("is_active", true)
        .order("position", { ascending: true }),
      supabase
        .from("lead_magnets")
        .select("id, title, description")
        .eq("profile_id", user.id)
        .eq("is_active", true)
        .order("position", { ascending: true }),
    ]);

  const origin = resolveHttpsOrigin(requestHeaders.get("host"));
  const bioPageBase = profile?.username ? `${origin}/${profile.username}` : null;
  const bioPageUrl = bioPageBase
    ? `${bioPageBase}?utm_source=instagram&utm_medium=dm`
    : null;

  return {
    bioPageUrl,
    links: (links ?? []).filter((link) => HTTPS_PREFIX.test(link.url)),
    products: (products ?? []).map((product) => ({
      ...product,
      image_url:
        product.image_url && HTTPS_PREFIX.test(product.image_url)
          ? product.image_url
          : null,
      product_url:
        product.product_url && HTTPS_PREFIX.test(product.product_url)
          ? product.product_url
          : null,
    })),
    leadMagnets: (leadMagnets ?? []).map((magnet) => ({
      ...magnet,
      url: bioPageUrl,
    })),
  };
}
