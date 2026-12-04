"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkLinkPlanFeatures, checkPlanLimit } from "@/lib/billing/limits";
import { isHttpUrl } from "@/lib/validation/fields";
import type { LinkIconKey, LinkType, Profile } from "@/types";
import type { LinkFormInitialValues } from "@/features/links/components/LinkForm";

export type LinkFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

const LINK_TYPES: LinkType[] = ["website", "youtube", "blog", "product", "custom"];
const ICON_KEYS: LinkIconKey[] = ["link", "youtube", "instagram", "globe", "mail", "custom"];

interface LinkFields {
  title: string;
  subtitle: string | null;
  url: string;
  link_type: LinkType;
  icon: LinkIconKey | null;
  custom_icon_url: string | null;
  is_active: boolean;
  is_featured: boolean;
}

function readLinkFields(
  formData: FormData
): { ok: true; fields: LinkFields } | { ok: false; error: string } {
  const title = String(formData.get("title") ?? "").trim();
  const subtitle = String(formData.get("subtitle") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const linkTypeRaw = String(formData.get("link_type") ?? "custom");
  const iconRaw = String(formData.get("icon") ?? "");
  const customIconUrl = String(formData.get("custom_icon_url") ?? "").trim();

  if (!title) {
    return { ok: false, error: "Title is required." };
  }

  if (!isHttpUrl(url)) {
    return { ok: false, error: "URL must be a valid http:// or https:// link." };
  }

  if (customIconUrl && !isHttpUrl(customIconUrl)) {
    return { ok: false, error: "Custom icon must be an uploaded image." };
  }

  const linkType = LINK_TYPES.includes(linkTypeRaw as LinkType)
    ? (linkTypeRaw as LinkType)
    : "custom";

  const icon = ICON_KEYS.includes(iconRaw as LinkIconKey) ? (iconRaw as LinkIconKey) : null;

  return {
    ok: true,
    fields: {
      title,
      subtitle: subtitle || null,
      url,
      link_type: linkType,
      icon,
      custom_icon_url: icon === "custom" && customIconUrl ? customIconUrl : null,
      is_active: formData.get("is_active") === "on",
      is_featured: formData.get("is_featured") === "on",
    },
  };
}

async function createLinkCore(formData: FormData): Promise<LinkFormState> {
  const parsed = readLinkFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "links");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkLinkPlanFeatures(user.id, parsed.fields);
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { data: last } = await supabase
    .from("profile_links")
    .select("position")
    .eq("profile_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("profile_links").insert({
    profile_id: user.id,
    title: parsed.fields.title,
    subtitle: parsed.fields.subtitle,
    url: parsed.fields.url,
    link_type: parsed.fields.link_type,
    icon: parsed.fields.icon,
    custom_icon_url: parsed.fields.custom_icon_url,
    is_active: parsed.fields.is_active,
    is_featured: parsed.fields.is_featured,
    position: (last?.position ?? 0) + 1,
  });

  if (error) return { error: error.message };

  revalidatePath("/dashboard/links");
  return { ok: true };
}

/** Used by the "Add link" modal — reports success back so the modal can
 *  close itself instead of navigating away. */
export async function createLink(
  _prevState: LinkFormState,
  formData: FormData
): Promise<LinkFormState> {
  return createLinkCore(formData);
}

async function updateLinkCore(id: string, formData: FormData): Promise<LinkFormState> {
  const parsed = readLinkFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: true });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkLinkPlanFeatures(user.id, parsed.fields);
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { error } = await supabase
    .from("profile_links")
    .update({
      title: parsed.fields.title,
      subtitle: parsed.fields.subtitle,
      url: parsed.fields.url,
      link_type: parsed.fields.link_type,
      icon: parsed.fields.icon,
      custom_icon_url: parsed.fields.custom_icon_url,
      is_active: parsed.fields.is_active,
      is_featured: parsed.fields.is_featured,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/links");
  return { ok: true };
}

/** Used by the edit modal — reports success back instead of navigating away. */
export async function updateLink(
  id: string,
  _prevState: LinkFormState,
  formData: FormData
): Promise<LinkFormState> {
  return updateLinkCore(id, formData);
}

export async function deleteLink(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("profile_links").delete().eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/links");
}

export async function deleteLinks(ids: string[]) {
  if (ids.length === 0) return;

  const supabase = await createClient();
  const { error } = await supabase.from("profile_links").delete().in("id", ids);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/links");
}

export async function toggleLinkActive(id: string, isActive: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: true });
  if (!limitCheck.allowed) throw new Error(limitCheck.error);

  const { error } = await supabase
    .from("profile_links")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/dashboard/links");
}

/** Persists a full drag-and-drop reorder: `orderedIds` is the new top-to-bottom order. */
export async function reorderLinks(orderedIds: string[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: true });
  if (!limitCheck.allowed) throw new Error(limitCheck.error);

  const updates = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("profile_links")
        .update({ position: index })
        .eq("id", id)
        .eq("profile_id", user.id)
    )
  );

  const failed = updates.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);

  revalidatePath("/dashboard/links");
}

export interface LinkFormData {
  userId: string;
  profile: {
    brandColor: string;
    avatarUrl: string | null;
    displayName: string | null;
    username: string | null;
    bio: string | null;
  };
  initialValues?: LinkFormInitialValues;
}

/** Fetches everything the link-form modal needs to render — the profile
 *  (for the preview) always, and the link's own data when editing — in one
 *  round trip from the client, since the modal isn't backed by a
 *  server-rendered page. */
export async function getLinkFormData(
  id?: string
): Promise<LinkFormData | { error: string; code?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: Boolean(id) });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const profilePromise = supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!id) {
    const { data: profile } = await profilePromise;
    return { userId: user.id, profile: formatLinkFormProfile(profile) };
  }

  const [{ data: profile }, { data: link }] = await Promise.all([
    profilePromise,
    supabase
      .from("profile_links")
      .select(
        "title, subtitle, url, link_type, icon, custom_icon_url, is_active, is_featured"
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (!link) {
    return { error: "Link not found." };
  }

  return {
    userId: user.id,
    profile: formatLinkFormProfile(profile),
    initialValues: {
      title: link.title,
      subtitle: link.subtitle,
      url: link.url,
      link_type: link.link_type,
      icon: link.icon,
      custom_icon_url: link.custom_icon_url,
      is_active: link.is_active,
      is_featured: link.is_featured,
    },
  };
}

function formatLinkFormProfile(profile: Profile | null | undefined) {
  return {
    brandColor: profile?.brand_color || "#6366f1",
    avatarUrl: profile?.avatar_url ?? null,
    displayName: profile?.display_name ?? null,
    username: profile?.username ?? null,
    bio: profile?.bio ?? null,
  };
}
