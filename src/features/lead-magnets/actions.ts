"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit } from "@/lib/billing/limits";
import {
  formBoolean,
  httpUrlSchema,
  optionalHttpUrlSchema,
  optionalNullableText,
  parseFormData,
  requiredText,
} from "@/lib/validation/zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LeadMagnetFormInitialValues } from "@/features/lead-magnets/components/LeadMagnetForm";

export type LeadMagnetFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

const optionalShortLabel = optionalNullableText.transform((v) =>
  v ? v.slice(0, 40) : null
);

const leadMagnetFieldsSchema = z.object({
  title: requiredText("Title is required."),
  description: optionalNullableText,
  cover_url: optionalHttpUrlSchema("Cover image must be a valid uploaded image."),
  badge_label: optionalShortLabel,
  cta_label: optionalShortLabel,
  file_url: httpUrlSchema("Upload a file before saving."),
  file_name: optionalNullableText,
  is_active: formBoolean,
});

type LeadMagnetFields = z.output<typeof leadMagnetFieldsSchema>;

function readLeadMagnetFields(
  formData: FormData
): { ok: true; fields: LeadMagnetFields } | { ok: false; error: string } {
  const parsed = parseFormData(leadMagnetFieldsSchema, formData);
  if (!parsed.ok) return parsed;
  return { ok: true, fields: parsed.data };
}

async function createLeadMagnetCore(formData: FormData): Promise<LeadMagnetFormState> {
  const parsed = readLeadMagnetFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "lead_magnets");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const { data: last } = await supabase
    .from("lead_magnets")
    .select("position")
    .eq("profile_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("lead_magnets").insert({
    profile_id: user.id,
    title: parsed.fields.title,
    description: parsed.fields.description,
    cover_url: parsed.fields.cover_url,
    badge_label: parsed.fields.badge_label,
    cta_label: parsed.fields.cta_label,
    file_url: parsed.fields.file_url,
    file_name: parsed.fields.file_name,
    is_active: parsed.fields.is_active,
    position: (last?.position ?? 0) + 1,
  });

  if (error) return { error: error.message };

  revalidatePath("/dashboard/lead-magnets");
  return { ok: true };
}

/** Used by the "Add lead magnet" modal — reports success back so the modal
 *  can close itself instead of navigating away. */
export async function createLeadMagnet(
  _prevState: LeadMagnetFormState,
  formData: FormData
): Promise<LeadMagnetFormState> {
  return createLeadMagnetCore(formData);
}

async function updateLeadMagnetCore(id: string, formData: FormData): Promise<LeadMagnetFormState> {
  const parsed = readLeadMagnetFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "lead_magnets", { featureOnly: true });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const { error } = await supabase
    .from("lead_magnets")
    .update({
      title: parsed.fields.title,
      description: parsed.fields.description,
      cover_url: parsed.fields.cover_url,
      badge_label: parsed.fields.badge_label,
      cta_label: parsed.fields.cta_label,
      file_url: parsed.fields.file_url,
      file_name: parsed.fields.file_name,
      is_active: parsed.fields.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/lead-magnets");
  return { ok: true };
}

/** Used by the edit modal — reports success back instead of navigating away. */
export async function updateLeadMagnet(
  id: string,
  _prevState: LeadMagnetFormState,
  formData: FormData
): Promise<LeadMagnetFormState> {
  return updateLeadMagnetCore(id, formData);
}

export async function deleteLeadMagnet(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("lead_magnets").delete().eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/lead-magnets");
  return actionOk();
}

export async function deleteLeadMagnets(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from("lead_magnets").delete().in("id", ids);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/lead-magnets");
  return actionOk();
}

export async function toggleLeadMagnetActive(id: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "lead_magnets", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const { error } = await supabase
    .from("lead_magnets")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath("/dashboard/lead-magnets");
  return actionOk();
}

/** Persists a full drag-and-drop reorder: `orderedIds` is the new top-to-bottom order. */
export async function reorderLeadMagnets(orderedIds: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, "lead_magnets", { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const updates = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("lead_magnets")
        .update({ position: index })
        .eq("id", id)
        .eq("profile_id", user.id)
    )
  );

  const failed = updates.find((result) => result.error);
  if (failed?.error) return actionErr(failed.error.message);

  revalidatePath("/dashboard/lead-magnets");
  return actionOk();
}

export interface LeadMagnetFormData {
  userId: string;
  initialValues?: LeadMagnetFormInitialValues;
}

/** Fetches the lead magnet's own data when editing — the modal isn't backed
 *  by a server-rendered page, so it fetches on mount instead. */
export async function getLeadMagnetFormData(
  id?: string
): Promise<LeadMagnetFormData | { error: string; code?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "lead_magnets", {
    featureOnly: Boolean(id),
  });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  if (!id) {
    return { userId: user.id };
  }

  // file_url isn't readable through the user's own client (see the
  // lead_magnets column grants), so read it with the service role, scoped to
  // the owner.
  const { data: magnet } = await createAdminClient()
    .from("lead_magnets")
    .select("title, description, cover_url, badge_label, cta_label, file_url, file_name, is_active")
    .eq("id", id)
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!magnet) {
    return { error: "Lead magnet not found." };
  }

  return {
    userId: user.id,
    initialValues: {
      title: magnet.title,
      description: magnet.description,
      cover_url: magnet.cover_url,
      badge_label: magnet.badge_label,
      cta_label: magnet.cta_label,
      file_url: magnet.file_url,
      file_name: magnet.file_name,
      is_active: magnet.is_active,
    },
  };
}
