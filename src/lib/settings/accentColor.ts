import "server-only";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_ACCENT } from "@/lib/utils/color";

/**
 * Cached app-wide accent color lookup.
 * Uses a cookie-free anon client so RootLayout does not opt every route
 * (landing, legal, public profile) into dynamic rendering.
 */
export const getAppAccentColor = unstable_cache(
  async (): Promise<string> => {
    const supabase = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const { data } = await supabase
      .from("app_settings")
      .select("accent_color")
      .eq("id", 1)
      .maybeSingle<{ accent_color: string }>();

    return data?.accent_color ?? DEFAULT_ACCENT;
  },
  ["app-settings-accent-color"],
  { revalidate: 300, tags: ["app-settings"] }
);
