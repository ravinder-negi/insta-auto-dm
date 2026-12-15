import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Per-request cached auth user lookup for Server Components and server helpers.
 * Deduplicates `supabase.auth.getUser()` calls across layout, page, and gates
 * within the same React render pass.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});
