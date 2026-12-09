"use server";

import { revalidatePath } from "next/cache";
import { requireAdminUser } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/features/admin/plans/actions";

export async function deleteContactMessage(messageId: string): Promise<ActionResult> {
  await requireAdminUser();
  const admin = createAdminClient();
  const { error } = await admin.from("contact_messages").delete().eq("id", messageId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/dashboard/admin/messages");
  revalidatePath("/dashboard/admin");
  return { ok: true };
}
