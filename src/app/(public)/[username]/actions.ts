"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserBillingContext } from "@/lib/billing/plans";
import { DEFAULT_PLAN_LIMITS } from "@/lib/plans/limits";
import { leadMagnetDownloadUrl } from "@/lib/storage/leadMagnetFiles";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** Public, unauthenticated: logs one page view of a published profile. Fired
 *  from the page component on every render — RLS (`profile_views_insert_public`)
 *  re-checks the profile is still published, so a rejected insert never fails
 *  the page, but it's logged (not swallowed) so a misconfigured policy or a
 *  missing migration shows up in the server console instead of vanishing.
 *
 *  Takes a pre-built client rather than calling createClient() itself: this
 *  runs inside next/server's `after()`, and createClient() reads cookies(),
 *  which `after()` callbacks aren't allowed to call. */
function clampText(value: string | null, maxLength: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

export async function recordProfileView(
  supabase: SupabaseServerClient,
  profileId: string,
  referrer: string | null,
  utm: { source: string | null; medium: string | null; campaign: string | null }
) {
  const { error } = await supabase.from("profile_views").insert({
    profile_id: profileId,
    referrer: clampText(referrer, 500),
    utm_source: clampText(utm.source, 120),
    utm_medium: clampText(utm.medium, 120),
    utm_campaign: clampText(utm.campaign, 120),
  });

  if (error) {
    console.error("[recordProfileView] insert failed:", error.message, { profileId });
  }
}

export type LeadMagnetSubmitState =
  | { error: string }
  | { success: true; fileUrl: string }
  | undefined;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Public, unauthenticated: a visitor trades their email for a lead magnet's
 *  download link. RLS (`lead_magnet_leads_insert_public`) re-checks that the
 *  magnet is active and the profile is published, so this can't be abused to
 *  write leads against arbitrary/unpublished magnets. */
export async function submitLeadMagnetEmail(
  leadMagnetId: string,
  _prevState: LeadMagnetSubmitState,
  formData: FormData
): Promise<LeadMagnetSubmitState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  if (!EMAIL_PATTERN.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const supabase = await createClient();

  // file_url isn't readable by visitors (see the lead_magnets column grants),
  // so it's read with the service role, re-applying the public visibility
  // rule: active magnet on a published profile.
  const { data: magnet, error: magnetError } = await createAdminClient()
    .from("lead_magnets")
    .select("id, profile_id, file_url, profiles!inner(is_published)")
    .eq("id", leadMagnetId)
    .eq("is_active", true)
    .eq("profiles.is_published", true)
    .maybeSingle();

  if (magnetError || !magnet) {
    return { error: "This download is no longer available." };
  }

  const billing = await getUserBillingContext(magnet.profile_id, createAdminClient()).catch(
    () => null
  );
  const limits = billing?.currentPlan.limits ?? DEFAULT_PLAN_LIMITS;
  if (!limits.allow_lead_magnets) {
    return { error: "This download is no longer available." };
  }

  const { error } = await supabase.from("lead_magnet_leads").insert({
    lead_magnet_id: magnet.id,
    profile_id: magnet.profile_id,
    email,
  });

  // 23505 = unique violation: this visitor already submitted their email for
  // this magnet — treat as success and hand back the download link again.
  if (error && error.code !== "23505") {
    return { error: "Something went wrong. Try again." };
  }

  const fileUrl = await leadMagnetDownloadUrl(magnet.file_url);
  if (!fileUrl) {
    return { error: "This download is no longer available." };
  }

  return { success: true, fileUrl };
}
