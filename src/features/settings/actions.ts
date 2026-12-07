"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DELETE_CONFIRMATION } from "./constants";
import { deleteUserAccountById } from "./deleteUserAccount";

export type DeleteAccountState = { error: string } | undefined;

/**
 * Permanently deletes the signed-in user and everything they own.
 */
export async function deleteAccount(
  _prevState: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  // Checked here too: the UI check is only a convenience.
  if (String(formData.get("confirmation") ?? "").trim() !== DELETE_CONFIRMATION) {
    return { error: `Type ${DELETE_CONFIRMATION} to confirm.` };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const result = await deleteUserAccountById(user.id);
  if (!result.ok) {
    return { error: result.error };
  }

  // The user is gone; this only clears the session cookies.
  await supabase.auth.signOut().catch(() => undefined);

  redirect("/");
}
