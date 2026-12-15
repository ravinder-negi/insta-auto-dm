"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkLinkPlanFeatures, checkPlanLimit } from "@/lib/billing/limits";
import {
  formBoolean,
  httpUrlSchema,
  optionalHttpUrlSchema,
  optionalNullableText,
  parseFormData,
  requiredText,
} from "@/lib/validation/zod";
import type { LinkIconKey, LinkType, Profile } from "@/types";
import type { LinkFormInitialValues } from "@/features/links/components/LinkForm";

export type LinkFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

const LINK_TYPES = ["website", "youtube", "blog", "product", "custom"] as const satisfies readonly LinkType[];
const ICON_KEYS = ["link", "youtube", "instagram", "globe", "mail", "custom"] as const satisfies readonly LinkIconKey[];

const linkFieldsSchema = z
  .object({
    title: requiredText("Title is required."),
    subtitle: optionalNullableText,
    url: httpUrlSchema("URL must be a valid http:// or https:// link."),
    link_type: z.enum(LINK_TYPES).catch("custom"),
    icon: z.enum(ICON_KEYS).nullable().catch(null),
    custom_icon_url: optionalHttpUrlSchema("Custom icon must be an uploaded image."),
    is_active: formBoolean,
    is_featured: formBoolean,
  })
  .transform((data) => ({
    ...data,
    custom_icon_url: data.icon === "custom" ? data.custom_icon_url : null,
  }));

type LinkFields = z.output<typeof linkFieldsSchema>;

function readLinkFields(
  formData: FormData
): { ok: true; fields: LinkFields } | { ok: false; error: string } {
  const parsed = parseFormData(linkFieldsSchema, formData);
  if (!parsed.ok) return parsed;
  return { ok: true, fields: parsed.data };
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

export async function deleteLink(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("profile_links").delete().eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/links");
  return actionOk();
}

export async function deleteLinks(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from("profile_links").delete().in("id", ids);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/links");
  return actionOk();
}

export async function toggleLinkActive(id: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const { error } = await supabase
    .from("profile_links")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/links");
  return actionOk();
}

/** Persists a full drag-and-drop reorder: `orderedIds` is the new top-to-bottom order. */
export async function reorderLinks(orderedIds: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "links", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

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
  if (failed?.error) return actionErr(failed.error.message);

  revalidatePath("/dashboard/links");
  return actionOk();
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
