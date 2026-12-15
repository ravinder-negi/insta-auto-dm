"use server";

import { revalidatePath } from "next/cache";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit, checkRulePlanFeatures } from "@/lib/billing/limits";
import { getLinkInBioOptions } from "@/lib/linkInBio/getLinkInBioOptions";
import type { LinkInBioOptions } from "@/types";
import {
  MAX_TOTAL_DELAY_SECONDS,
  followupFromMinutes,
} from "@/features/rules/components/wizard/shared";
import {
  ATTACHMENT_TYPE_VALUES,
  BUTTON_LABEL_MAX_LENGTH,
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DM_MAX_LENGTH,
  DM_REPEAT_DAYS,
  KEYWORD_MATCHES,
  MAX_BUTTONS,
  MAX_FOLLOWUPS,
  MAX_FOLLOWUP_DELAY_MINUTES,
  MAX_PUBLIC_REPLIES,
  MIN_DELAY_SECONDS,
  PUBLIC_REPLY_MAX_LENGTH,
  SERVER_MAX_KEYWORDS,
  TRIGGER_TYPES,
  type AttachmentTypeValue,
  type AutomationTriggerType,
} from "@/features/automation/constants";
import {
  automationButtonsArraySchema,
  dedupeTrimmedList,
  dmCopyLengthSchema,
  isHttpsUrl,
} from "@/features/automation/validation";
import type { RuleWizardInitialValues } from "@/features/rules/components/wizard/RuleWizard";

export type RuleFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

type TriggerType = AutomationTriggerType;

const MAX_KEYWORDS = SERVER_MAX_KEYWORDS;
const MAX_DELAY_SECONDS = MAX_TOTAL_DELAY_SECONDS;

type KeywordMatch = (typeof KEYWORD_MATCHES)[number];

export interface RuleButton {
  label: string;
  url: string;
}

export interface RuleFollowup {
  step_order: number;
  delay_minutes: number;
  message: string;
}

interface RuleFields {
  instagram_account_id: string;
  name: string;
  trigger_type: TriggerType;
  keyword_match: KeywordMatch;
  keywords: string[];
  excluded_keywords: string[];
  /** dm_keyword only; false for every other trigger. */
  keyword_exact: boolean;
  /** dm_keyword only; null = once per person, and for other triggers. */
  dm_repeat_after_days: number | null;
  /** Kept in sync with keywords[0] for readers still on the single column. */
  keyword: string | null;
  instagram_media_id: string | null;
  /** Only set for post_share — see shared.ts. */
  instagram_media_shortcode: string | null;
  send_delay_seconds: number;
  dm_message: string;
  dm_buttons: RuleButton[];
  dm_button_card_title: string | null;
  dm_card_subtitle: string | null;
  dm_default_action_url: string | null;
  require_follow: boolean;
  follow_prompt_message: string | null;
  collect_email: boolean;
  email_prompt_message: string | null;
  send_public_reply: boolean;
  public_reply_messages: string[];
  /** Kept in sync with public_reply_messages[0]. */
  public_reply_message: string | null;
  attachment_url: string | null;
  attachment_type: AttachmentTypeValue | null;
}

/** Trims, drops blanks and removes case-insensitive duplicates, keeping the
 *  casing the user typed. */
function readList(formData: FormData, field: string, limit: number): string[] {
  return dedupeTrimmedList(formData.getAll(field), limit);
}

/** Buttons travel as one JSON field — they're the only nested shape in the
 *  form, and pairing parallel getAll() lists would be more fragile. */
function readButtons(formData: FormData): RuleButton[] | { error: string } {
  const raw = String(formData.get("dm_buttons") ?? "").trim();
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Buttons could not be read. Please re-add them." };
  }

  if (!Array.isArray(parsed)) return [];

  const checked = automationButtonsArraySchema.safeParse(parsed.slice(0, MAX_BUTTONS));
  if (!checked.success) {
    return {
      error:
        checked.error.issues[0]?.message ??
        `Button labels must be ${BUTTON_LABEL_MAX_LENGTH} characters or fewer.`,
    };
  }

  return checked.data;
}

/** Follow-ups arrive as two parallel lists, one entry per card. */
function readFollowups(formData: FormData): RuleFollowup[] | { error: string } {
  const delays = formData.getAll("followup_delay_minutes");
  const messages = formData.getAll("followup_message");

  const followups: RuleFollowup[] = [];

  for (let index = 0; index < Math.min(delays.length, MAX_FOLLOWUPS); index += 1) {
    const message = String(messages[index] ?? "").trim();
    const delayMinutes = Number(String(delays[index] ?? ""));

    if (!message) continue;

    if (!dmCopyLengthSchema.safeParse(message).success) {
      return {
        error: `Follow-up messages must be ${DM_MAX_LENGTH} characters or fewer.`,
      };
    }

    if (
      !Number.isFinite(delayMinutes) ||
      delayMinutes < 1 ||
      delayMinutes > MAX_FOLLOWUP_DELAY_MINUTES
    ) {
      return {
        error: "Follow-up delays must be between 1 minute and 23 hours.",
      };
    }

    followups.push({
      step_order: followups.length + 1,
      delay_minutes: Math.round(delayMinutes),
      message,
    });
  }

  return followups;
}

function readRuleFields(
  formData: FormData
):
  | { ok: true; fields: RuleFields; followups: RuleFollowup[] }
  | { ok: false; error: string } {
  const instagramAccountId = String(formData.get("instagram_account_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const triggerTypeRaw = String(
    formData.get("trigger_type") ?? "comment_keyword"
  ).trim();
  const keywordMatchRaw = String(formData.get("keyword_match") ?? "specific").trim();
  const keywords = readList(formData, "keywords", MAX_KEYWORDS);
  const excludedKeywords = readList(formData, "excluded_keywords", MAX_KEYWORDS);
  const instagramMediaIdRaw = String(formData.get("instagram_media_id") ?? "").trim();
  const instagramMediaShortcodeRaw = String(
    formData.get("instagram_media_shortcode") ?? ""
  ).trim();
  const dmMessage = String(formData.get("dm_message") ?? "").trim();
  const requireFollow = formData.get("require_follow") === "on";
  const followPromptMessage = String(formData.get("follow_prompt_message") ?? "").trim();
  const sendPublicReply = formData.get("send_public_reply") === "on";
  const publicReplyMessages = readList(
    formData,
    "public_reply_messages",
    MAX_PUBLIC_REPLIES
  );
  const attachmentUrl = String(formData.get("attachment_url") ?? "").trim();
  const attachmentTypeRaw = String(formData.get("attachment_type") ?? "").trim();
  const collectEmail = formData.get("collect_email") === "on";
  const emailPromptMessage = String(formData.get("email_prompt_message") ?? "").trim();
  const delayValue = Number(String(formData.get("send_delay_value") ?? "0"));
  const delayUnit = String(formData.get("send_delay_unit") ?? "second").trim();

  const sendDelaySeconds = Math.round(
    (Number.isFinite(delayValue) && delayValue > 0 ? delayValue : 0) *
      (delayUnit === "minute" ? 60 : 1)
  );

  const buttons = readButtons(formData);
  if ("error" in buttons) return { ok: false, error: buttons.error };

  const cardTitle = String(formData.get("dm_button_card_title") ?? "")
    .trim()
    .slice(0, CARD_TITLE_MAX_LENGTH);

  const cardSubtitle = String(formData.get("dm_card_subtitle") ?? "")
    .trim()
    .slice(0, CARD_SUBTITLE_MAX_LENGTH);

  const defaultActionUrl = String(
    formData.get("dm_default_action_url") ?? ""
  ).trim();

  const followups = readFollowups(formData);
  if ("error" in followups) return { ok: false, error: followups.error };

  const keywordExact = formData.get("keyword_exact") === "on";
  const dmRepeatRaw = Number(String(formData.get("dm_repeat_after_days") ?? ""));
  const dmRepeatAfterDays = DM_REPEAT_DAYS.includes(
    dmRepeatRaw as (typeof DM_REPEAT_DAYS)[number]
  )
    ? dmRepeatRaw
    : null;

  const keywordMatch = KEYWORD_MATCHES.includes(keywordMatchRaw as KeywordMatch)
    ? (keywordMatchRaw as KeywordMatch)
    : "specific";

  const triggerType = TRIGGER_TYPES.includes(triggerTypeRaw as TriggerType)
    ? (triggerTypeRaw as TriggerType)
    : "comment_keyword";

  const isDm = triggerType === "dm_keyword";

  // A shared post/reel carries no text to match a keyword against —
  // enforce "any" server-side too, not just via the wizard's forced choice.
  // A DM rule is the opposite: replying to every DM would hijack real
  // conversations, so it always needs keywords.
  const effectiveKeywordMatch =
    triggerType === "post_share" ? "any" : isDm ? "specific" : keywordMatch;

  // A story reply, a post/reel share or a DM has no comment to publicly
  // reply to.
  const effectiveSendPublicReply =
    triggerType === "story_reply" || triggerType === "post_share" || isDm
      ? false
      : sendPublicReply;

  // A Live's media id doesn't exist until the broadcast starts — enforce
  // account-wide server-side too, not just via the wizard's forced "any"
  // scope. A DM isn't tied to any media.
  const effectiveInstagramMediaId =
    triggerType === "live_comment" || isDm ? null : instagramMediaIdRaw || null;

  // A shared DM's attachment doesn't always carry a parseable permalink (an
  // image-post share is often a CDN redirect url with no shortcode in it),
  // so a post_share rule also stores the shortcode as a fallback match key
  // alongside the real media id above — only used when scoped to one post
  // (an empty value here means "any post/reel").
  const effectiveInstagramMediaShortcode =
    triggerType === "post_share" ? instagramMediaShortcodeRaw || null : null;

  // With buttons, the card itself can carry the whole message (title +
  // subtitle) — the separate DM text becomes optional extra copy.
  // An attachment goes out on its own, so it can stand in for the text too.
  if (
    !instagramAccountId ||
    !name ||
    (!dmMessage && buttons.length === 0 && !attachmentUrl)
  ) {
    return {
      ok: false,
      error: "Account, name, and DM message are required.",
    };
  }

  if (effectiveKeywordMatch === "specific" && keywords.length === 0) {
    return {
      ok: false,
      error: isDm
        ? "Add at least one keyword."
        : "Add at least one keyword, or switch the trigger to match everything.",
    };
  }

  if (sendDelaySeconds < MIN_DELAY_SECONDS) {
    return { ok: false, error: "Set a time delay of at least 1 second." };
  }

  if (sendDelaySeconds > MAX_DELAY_SECONDS) {
    return { ok: false, error: "The time delay can be at most 23 hours." };
  }

  // Follow-ups are timed from the primary DM, so the delay plus the latest
  // follow-up must still fit inside Instagram's 24-hour messaging window.
  if (
    followups.some(
      (followup) => sendDelaySeconds + followup.delay_minutes * 60 > MAX_DELAY_SECONDS
    )
  ) {
    return {
      ok: false,
      error:
        "The time delay plus each follow-up's delay can be at most 23 hours in total.",
    };
  }

  if (buttons.length > 0 && !cardTitle) {
    return {
      ok: false,
      error: "Give the button card a title.",
    };
  }

  if (dmMessage && !dmCopyLengthSchema.safeParse(dmMessage).success) {
    return {
      ok: false,
      error: `DM message must be ${DM_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (defaultActionUrl && !isHttpsUrl(defaultActionUrl)) {
    return {
      ok: false,
      error: "The card's tap link must be a valid https:// URL.",
    };
  }

  if (collectEmail && !emailPromptMessage) {
    return {
      ok: false,
      error: "Write the message that asks for an email address.",
    };
  }

  if (collectEmail && !dmCopyLengthSchema.safeParse(emailPromptMessage).success) {
    return {
      ok: false,
      error: `Email prompt must be ${DM_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (requireFollow && !followPromptMessage) {
    return {
      ok: false,
      error: "Follow-prompt message is required when 'Require follow' is on.",
    };
  }

  if (requireFollow && !dmCopyLengthSchema.safeParse(followPromptMessage).success) {
    return {
      ok: false,
      error: `Follow-prompt message must be ${DM_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (effectiveSendPublicReply && publicReplyMessages.length === 0) {
    return {
      ok: false,
      error: "Add at least one comment response when auto-reply is on.",
    };
  }

  if (
    effectiveSendPublicReply &&
    publicReplyMessages.some((message) => message.length > PUBLIC_REPLY_MAX_LENGTH)
  ) {
    return {
      ok: false,
      error: `Each comment response must be ${PUBLIC_REPLY_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (attachmentUrl && !isHttpsUrl(attachmentUrl)) {
    return { ok: false, error: "Attachment URL must be a valid https:// link." };
  }

  const attachmentType = ATTACHMENT_TYPE_VALUES.includes(
    attachmentTypeRaw as AttachmentTypeValue
  )
    ? (attachmentTypeRaw as AttachmentTypeValue)
    : "image";

  const effectiveKeywords = effectiveKeywordMatch === "any" ? [] : keywords;

  return {
    ok: true,
    followups,
    fields: {
      instagram_account_id: instagramAccountId,
      name,
      trigger_type: triggerType,
      keyword_match: effectiveKeywordMatch,
      keywords: effectiveKeywords,
      excluded_keywords: excludedKeywords,
      keyword_exact: isDm ? keywordExact : false,
      dm_repeat_after_days: isDm ? dmRepeatAfterDays : null,
      keyword: effectiveKeywords[0] ?? null,
      instagram_media_id: effectiveInstagramMediaId,
      instagram_media_shortcode: effectiveInstagramMediaShortcode,
      send_delay_seconds: sendDelaySeconds,
      // A card subtitle means this is a template card — its text lives in
      // the subtitle, not a separate DM, so drop any stale dm_message to
      // avoid sending it as a duplicate bubble before the card.
      dm_message: cardSubtitle ? "" : dmMessage,
      dm_buttons: buttons,
      dm_button_card_title: buttons.length > 0 ? cardTitle : null,
      dm_card_subtitle: buttons.length > 0 ? cardSubtitle || null : null,
      dm_default_action_url: buttons.length > 0 ? defaultActionUrl || null : null,
      require_follow: requireFollow,
      follow_prompt_message: requireFollow ? followPromptMessage : null,
      collect_email: collectEmail,
      email_prompt_message: collectEmail ? emailPromptMessage : null,
      send_public_reply: effectiveSendPublicReply,
      public_reply_messages: effectiveSendPublicReply ? publicReplyMessages : [],
      public_reply_message: effectiveSendPublicReply
        ? (publicReplyMessages[0] ?? null)
        : null,
      attachment_url: attachmentUrl || null,
      attachment_type: attachmentUrl ? attachmentType : null,
    },
  };
}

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
