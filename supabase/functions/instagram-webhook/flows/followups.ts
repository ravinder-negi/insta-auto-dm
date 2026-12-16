import { supabaseAdmin } from "../config.ts";
import type { RuleFollowup } from "../types.ts";

export async function resolveInstagramAccount(instagramAccountId: string | undefined): Promise<{
  id: string;
  instagram_user_id: string;
  username: string | null;
  access_token: string;
  is_active: boolean;
} | null> {
  if (!instagramAccountId) return null;

  const { data, error } = await supabaseAdmin
    .from("instagram_accounts")
    .select("id, instagram_user_id, username, access_token, is_active")
    .eq("instagram_user_id", instagramAccountId)
    .maybeSingle();

  if (error) {
    console.error("Failed to look up instagram_accounts:", error.message);
    return null;
  }

  return data;
}

export async function scheduleFollowups({
  ruleId,
  instagramAccountId,
  recipientIgId,
  baseDelaySeconds,
}: {
  ruleId: string;
  instagramAccountId: string;
  recipientIgId: string;
  baseDelaySeconds: number;
}) {
  const { data: followups, error } = await supabaseAdmin
    .from("automation_rule_followups")
    .select("step_order, delay_minutes, message")
    .eq("automation_rule_id", ruleId)
    .order("step_order");

  if (error) {
    console.error("Failed to load follow-ups:", error.message);
    return;
  }
  if (!followups?.length) return;

  const now = Date.now();

  const { error: insertError } = await supabaseAdmin.from("scheduled_dms").insert(
    (followups as RuleFollowup[]).map((followup) => ({
      instagram_account_id: instagramAccountId,
      automation_rule_id: ruleId,
      recipient_ig_id: recipientIgId,
      message: followup.message,
      message_payload: { text: followup.message },
      send_after: new Date(
        now + (baseDelaySeconds + followup.delay_minutes * 60) * 1000
      ).toISOString(),
    }))
  );

  if (insertError) {
    console.error("Failed to schedule follow-ups:", insertError.message);
  }
}
