import "server-only";

import { revalidatePath } from "next/cache";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { checkPlanLimit } from "@/lib/billing/limits";
import { createClient } from "@/lib/supabase/server";

export type CollectionTable = "profile_links" | "products" | "lead_magnets";
export type CollectionFeatureKey = Parameters<typeof checkPlanLimit>[1];

export async function deleteCollectionItem({
  table,
  path,
  id,
}: {
  table: CollectionTable;
  path: string;
  id: string;
}): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath(path);
  return actionOk();
}

export async function deleteCollectionItems({
  table,
  path,
  ids,
}: {
  table: CollectionTable;
  path: string;
  ids: string[];
}): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().in("id", ids);

  if (error) return actionErr(error.message);

  revalidatePath(path);
  return actionOk();
}

export async function toggleCollectionItemField({
  table,
  path,
  feature,
  id,
  field,
  value,
}: {
  table: CollectionTable;
  path: string;
  feature: CollectionFeatureKey;
  id: string;
  field: string;
  value: boolean;
}): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, feature, { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const { error } = await supabase
    .from(table)
    .update({ [field]: value, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return actionErr(error.message);

  revalidatePath(path);
  return actionOk();
}

export async function reorderCollectionItems({
  table,
  path,
  feature,
  orderedIds,
}: {
  table: CollectionTable;
  path: string;
  feature: CollectionFeatureKey;
  orderedIds: string[];
}): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionErr("Not signed in.");

  const limitCheck = await checkPlanLimit(user.id, feature, { featureOnly: true });
  if (!limitCheck.allowed) return actionErr(limitCheck.error);

  const updates = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from(table)
        .update({ position: index })
        .eq("id", id)
        .eq("profile_id", user.id)
    )
  );

  const failed = updates.find((result) => result.error);
  if (failed?.error) return actionErr(failed.error.message);

  revalidatePath(path);
  return actionOk();
}
