import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { unsubscribeFromWebhooks } from "@/lib/instagram/webhookSubscription";

/** Buckets where uploads live under `{userId}/…` (see the *Form components). */
const USER_UPLOAD_BUCKETS = ["avatars", "product-images", "link-icons", "lead-magnets"];

const GENERIC_DELETE_ERROR = "Couldn't delete your account. Try again or contact us.";

export type DeleteUserAccountResult = { ok: true } | { ok: false; error: string };

/**
 * Permanently deletes a user and everything they own.
 *
 * Order matters: Meta webhooks are unsubscribed while the tokens still exist,
 * storage is emptied (it doesn't cascade), then deleting the auth user
 * cascades through profiles to every table that hangs off it.
 */
export async function deleteUserAccountById(
  userId: string,
): Promise<DeleteUserAccountResult> {
  const admin = createAdminClient();

  const { data: accountTokens, error: tokensError } = await admin
    .from("instagram_accounts")
    .select("instagram_user_id, access_token")
    .eq("profile_id", userId);

  if (tokensError) {
    console.error("[deleteAccount] reading instagram_accounts failed:", tokensError.message);
  } else if (accountTokens && accountTokens.length > 0) {
    await Promise.all(
      accountTokens
        .filter((row) => row.instagram_user_id && row.access_token)
        .map((row) =>
          unsubscribeFromWebhooks(
            row.instagram_user_id as string,
            row.access_token as string,
          ),
        ),
    );
  }

  // Explicit, so tokens go even where the profile_id cascade isn't migrated yet.
  const { error: accountsError } = await admin
    .from("instagram_accounts")
    .delete()
    .eq("profile_id", userId);
  if (accountsError) {
    console.error("[deleteAccount] instagram_accounts delete failed:", accountsError.message);
    return { ok: false, error: GENERIC_DELETE_ERROR };
  }

  for (const bucket of USER_UPLOAD_BUCKETS) {
    const removed = await removeUserFolder(admin, bucket, userId);
    if (!removed) {
      return { ok: false, error: GENERIC_DELETE_ERROR };
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error("[deleteAccount] auth user delete failed:", deleteError.message);
    return { ok: false, error: GENERIC_DELETE_ERROR };
  }

  return { ok: true };
}

async function removeUserFolder(
  admin: ReturnType<typeof createAdminClient>,
  bucket: string,
  userId: string,
): Promise<boolean> {
  const storage = admin.storage.from(bucket);

  // Uploads are flat files directly under `{userId}/`. Remove in pages until
  // the folder lists empty.
  for (;;) {
    const { data, error } = await storage.list(userId, { limit: 1000 });
    if (error) {
      console.error(`[deleteAccount] listing ${bucket} failed:`, error.message);
      return false;
    }
    if (!data || data.length === 0) return true;

    const { error: removeError } = await storage.remove(data.map((f) => `${userId}/${f.name}`));
    if (removeError) {
      console.error(`[deleteAccount] removing from ${bucket} failed:`, removeError.message);
      return false;
    }
  }
}
