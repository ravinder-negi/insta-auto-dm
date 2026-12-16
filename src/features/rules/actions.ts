"use server";

import { revalidatePath } from "next/cache";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit, checkRulePlanFeatures } from "@/lib/billing/limits";
import { getLinkInBioOptions } from "@/lib/linkInBio/getLinkInBioOptions";
import type { LinkInBioOptions } from "@/types";
import { followupFromMinutes } from "@/features/rules/components/wizard/shared";
import type { RuleWizardInitialValues } from "@/features/rules/components/wizard/RuleWizard";
import {
  readRuleFields,
  type RuleButton,
  type RuleFollowup,
} from "./parseRuleForm";

export type { RuleButton, RuleFollowup };

export type RuleFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

/** Follow-ups are a small ordered list, so a replace is simpler — and safer
 *  against reordering — than diffing rows. Runs in one transaction (see
 *  replace_rule_followups): a failed insert keeps the old follow-ups. */
async function replaceFollowups(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ruleId: string,
  followups: RuleFollowup[]
): Promise<string | null> {
  const { error } = await supabase.rpc("replace_rule_followups", {
    p_rule_id: ruleId,
    p_followups: followups.map((followup) => ({
      step_order: followup.step_order,
      delay_minutes: followup.delay_minutes,
      message: followup.message,
    })),
  });

  return error ? error.message : null;
}

async function createRuleCore(formData: FormData): Promise<RuleFormState> {
  const parsed = readRuleFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "rules");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkRulePlanFeatures(user.id, {
    ...parsed.fields,
    followup_count: parsed.followups.length,
  });
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { data: created, error } = await supabase
    .from("automation_rules")
    .insert({
      ...parsed.fields,
      is_active: true,
    })
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  const followupError = await replaceFollowups(
    supabase,
    created.id as string,
    parsed.followups
  );
  if (followupError) {
    // Don't leave a half-saved rule behind for the retry to duplicate.
    await supabase.from("automation_rules").delete().eq("id", created.id);
    return { error: followupError };
  }

  revalidatePath("/dashboard/rules");
  return { ok: true };
}

/** Used by the "New rule" modal — reports success back so the modal can close
 *  itself instead of navigating away. */
export async function createRule(
  _prevState: RuleFormState,
  formData: FormData
): Promise<RuleFormState> {
  return createRuleCore(formData);
}

async function updateRuleCore(
  id: string,
  formData: FormData
): Promise<RuleFormState> {
  const parsed = readRuleFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  // Account and trigger type are fixed once a rule exists — its executions,
  // leads and stats belong to them. The edit form locks both; this keeps a
  // hand-built request from changing them anyway.
  const editableFields: Partial<typeof parsed.fields> = { ...parsed.fields };
  delete editableFields.instagram_account_id;
  delete editableFields.trigger_type;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "rules", { featureOnly: true });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkRulePlanFeatures(user.id, {
    ...parsed.fields,
    followup_count: parsed.followups.length,
  });
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { error } = await supabase
    .from("automation_rules")
    .update({ ...editableFields, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { error: error.message };
  }

  const followupError = await replaceFollowups(supabase, id, parsed.followups);
  if (followupError) return { error: followupError };

  revalidatePath("/dashboard/rules");
  return { ok: true };
}

/** Used by the edit modal — reports success back instead of navigating away. */
export async function updateRule(
  id: string,
  _prevState: RuleFormState,
  formData: FormData
): Promise<RuleFormState> {
  return updateRuleCore(id, formData);
}

export interface RuleFormData {
  accounts: { id: string; handle: string; label: string }[];
  linkInBio: LinkInBioOptions;
  initialValues?: RuleWizardInitialValues;
  name?: string;
}

/** Fetches everything the rule-form modal needs to render — the account list
 *  always, and the rule's own data when editing — in one round trip from the
 *  client, since the modal isn't backed by a server-rendered page anymore. */
export async function getRuleFormData(
  id?: string
): Promise<RuleFormData | { error: string; code?: "PLAN_LIMIT_REACHED" }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "rules", {
    featureOnly: Boolean(id),
  });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const accountsPromise = supabase
    .from("instagram_accounts")
    .select("id, username, instagram_user_id")
    .order("created_at", { ascending: false });
  const linkInBioPromise = getLinkInBioOptions();

  if (!id) {
    const [{ data }, linkInBio] = await Promise.all([accountsPromise, linkInBioPromise]);
    return { accounts: mapRuleFormAccounts(data), linkInBio };
  }

  const [{ data: accountsData }, linkInBio, { data: rule }] = await Promise.all([
    accountsPromise,
    linkInBioPromise,
    supabase
      .from("automation_rules")
      .select(
        "id, instagram_account_id, name, trigger_type, keyword_match, keywords, excluded_keywords, keyword, keyword_exact, dm_repeat_after_days, instagram_media_id, instagram_media_shortcode, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type, automation_rule_followups(step_order, delay_minutes, message)"
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (!rule) {
    return { error: "AutoDM not found." };
  }

  const keywords = rule.keywords?.length
    ? rule.keywords
    : rule.keyword
      ? [rule.keyword]
      : [];

  const publicReplyMessages = rule.public_reply_messages?.length
    ? rule.public_reply_messages
    : rule.public_reply_message
      ? [rule.public_reply_message]
      : [];

  const followups = (rule.automation_rule_followups ?? [])
    .slice()
    .sort((a, b) => a.step_order - b.step_order)
    .map((followup) => ({
      ...followupFromMinutes(followup.delay_minutes),
      message: followup.message,
    }));

  return {
    accounts: mapRuleFormAccounts(accountsData),
    linkInBio,
    name: rule.name,
    initialValues: {
      instagram_account_id: rule.instagram_account_id,
      name: rule.name,
      trigger_type: rule.trigger_type,
      keyword_match: rule.keyword_match,
      keywords,
      excluded_keywords: rule.excluded_keywords ?? [],
      keyword_exact: rule.keyword_exact,
      dm_repeat_after_days: rule.dm_repeat_after_days,
      instagram_media_id: rule.instagram_media_id,
      instagram_media_shortcode: rule.instagram_media_shortcode,
      dm_message: rule.dm_message,
      require_follow: rule.require_follow,
      follow_prompt_message: rule.follow_prompt_message,
      send_public_reply: rule.send_public_reply,
      public_reply_messages: publicReplyMessages,
      collect_email: rule.collect_email,
      email_prompt_message: rule.email_prompt_message,
      send_delay_seconds: rule.send_delay_seconds,
      dm_buttons: rule.dm_buttons,
      dm_button_card_title: rule.dm_button_card_title,
      dm_card_subtitle: rule.dm_card_subtitle,
      dm_default_action_url: rule.dm_default_action_url,
      followups,
      attachment_url: rule.attachment_url,
      attachment_type: rule.attachment_type,
    },
  };
}

function mapRuleFormAccounts(
  data: { id: string; username: string | null; instagram_user_id: string }[] | null
) {
  return (data ?? []).map((account) => {
    const handle = account.username ?? account.instagram_user_id;
    return { id: account.id, handle, label: `@${handle}` };
  });
}

export async function deleteRule(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("automation_rules").delete().eq("id", id);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/rules");
  return actionOk();
}

export async function deleteRules(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from("automation_rules").delete().in("id", ids);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/rules");
  return actionOk();
}

export async function toggleRuleActive(id: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return actionErr("Not signed in.");
  }
  const limitCheck = await checkPlanLimit(user.id, "rules", { featureOnly: true });
  if (!limitCheck.allowed) {
    return actionErr(limitCheck.error);
  }

  const { error } = await supabase
    .from("automation_rules")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/rules");
  return actionOk();
}

export async function duplicateRule(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return actionErr("Not signed in.");
  }
  const limitCheck = await checkPlanLimit(user.id, "rules");
  if (!limitCheck.allowed) {
    return actionErr(limitCheck.error);
  }

  const { data: rule, error: readError } = await supabase
    .from("automation_rules")
    .select(
      "instagram_account_id, name, trigger_type, keyword_match, keywords, excluded_keywords, keyword, keyword_exact, dm_repeat_after_days, instagram_media_id, instagram_media_shortcode, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type"
    )
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    return actionErr(readError.message);
  }
  if (!rule) {
    return actionErr("AutoDM not found.");
  }

  const { data: sourceFollowups, error: followupsReadError } = await supabase
    .from("automation_rule_followups")
    .select("step_order, delay_minutes, message")
    .eq("automation_rule_id", id)
    .order("step_order");

  if (followupsReadError) {
    return actionErr(followupsReadError.message);
  }

  const featureCheck = await checkRulePlanFeatures(user.id, {
    trigger_type: rule.trigger_type as string,
    instagram_media_id: rule.instagram_media_id as string | null,
    instagram_media_shortcode: rule.instagram_media_shortcode as string | null,
    keyword_match: rule.keyword_match as string,
    keywords: (rule.keywords as string[] | null) ?? [],
    excluded_keywords: (rule.excluded_keywords as string[] | null) ?? [],
    send_public_reply: Boolean(rule.send_public_reply),
    public_reply_messages: (rule.public_reply_messages as string[] | null) ?? [],
    require_follow: Boolean(rule.require_follow),
    collect_email: Boolean(rule.collect_email),
    dm_buttons: Array.isArray(rule.dm_buttons) ? rule.dm_buttons : [],
    dm_card_subtitle: (rule.dm_card_subtitle as string | null) ?? null,
    dm_default_action_url: (rule.dm_default_action_url as string | null) ?? null,
    attachment_url: (rule.attachment_url as string | null) ?? null,
    followup_count: sourceFollowups?.length ?? 0,
  });
  if (!featureCheck.allowed) {
    return actionErr(featureCheck.error);
  }

  const { data: copy, error } = await supabase
    .from("automation_rules")
    .insert({
      ...rule,
      name: `${rule.name} (copy)`,
      is_active: false,
    })
    .select("id")
    .single();

  if (error) {
    return actionErr(error.message);
  }

  const followupError = sourceFollowups?.length
    ? await replaceFollowups(supabase, copy.id as string, sourceFollowups as RuleFollowup[])
    : null;

  if (followupError) {
    // The copy would silently be missing its follow-ups; remove it instead.
    await supabase.from("automation_rules").delete().eq("id", copy.id);
    return actionErr(followupError);
  }

  revalidatePath("/dashboard/rules");
  return actionOk();
}
