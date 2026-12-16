import { createClient } from "npm:@supabase/supabase-js@2";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

const SUPABASE_SECRET_KEYS = JSON.parse(
  Deno.env.get("SUPABASE_SECRET_KEYS")!
);

export const SUPABASE_SECRET_KEY = SUPABASE_SECRET_KEYS["default"];

export const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);

export const VERIFY_TOKEN = Deno.env.get("INSTAGRAM_VERIFY_TOKEN")!;
export const META_APP_SECRET = Deno.env.get("META_APP_SECRET")!;

// Instagram API with Unified Login: graph.facebook.com, system-user token,
// explicit Instagram account id in every path.
export const INSTAGRAM_API_VERSION =
  Deno.env.get("INSTAGRAM_API_VERSION") || "v27.0";

// A leftover graph.instagram.com override (old Instagram Login setup) would
// fail every send with IGApiException 190, so it's ignored.
export const INSTAGRAM_GRAPH_BASE_URL = (() => {
  const override = Deno.env.get("INSTAGRAM_GRAPH_BASE_URL");
  if (!override) return "https://graph.facebook.com";
  if (override.includes("graph.instagram.com")) {
    console.warn(
      "Ignoring INSTAGRAM_GRAPH_BASE_URL=graph.instagram.com: Unified Login tokens only work on graph.facebook.com."
    );
    return "https://graph.facebook.com";
  }
  return override;
})();

/** Public instagram.com, for profile links sent inside DMs. */
export const INSTAGRAM_WEB_BASE_URL = "https://www.instagram.com";

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function logDbError(context: string, error: { message: string } | null | undefined) {
  if (error) {
    console.error(`[db] ${context}:`, error.message);
  }
}
