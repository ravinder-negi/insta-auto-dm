import {
  MAX_TOTAL_DELAY_SECONDS,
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

export interface RuleFields {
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

/** Parses and validates rule form fields from FormData into normalized DB columns + followups. */
export function readRuleFields(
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
