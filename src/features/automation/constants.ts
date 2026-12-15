/** Shared limits and enums for AutoDM rules and DM flows. */

export const DM_MAX_LENGTH = 1000;

export const SERVER_MAX_KEYWORDS = 200;
export const WIZARD_MAX_KEYWORDS = 20;

export const MAX_PUBLIC_REPLIES = 20;
export const PUBLIC_REPLY_SLOTS = 3;
export const PUBLIC_REPLY_MAX_LENGTH = 140;

export const MAX_BUTTONS = 3;
// Meta's URL-button title cap is 20 chars — a longer label risks truncation
// or rejection by Instagram's generic-template API.
export const BUTTON_LABEL_MAX_LENGTH = 20;
export const CARD_TITLE_MAX_LENGTH = 80;
export const CARD_SUBTITLE_MAX_LENGTH = 80;

export const MAX_FOLLOWUPS = 3;
export const MIN_DELAY_SECONDS = 1;
/** Instagram only allows a DM by user id within 24 hours of the person's
 *  last message, so delays + follow-ups can wait at most 23 hours total. */
export const MAX_FOLLOWUP_DELAY_HOURS = 23;
export const MAX_TOTAL_DELAY_SECONDS = MAX_FOLLOWUP_DELAY_HOURS * 60 * 60;
export const MAX_FOLLOWUP_DELAY_MINUTES = MAX_TOTAL_DELAY_SECONDS / 60;

export const MAX_FLOW_STEPS = 20;
export const MAX_FLOW_STEP_OPTIONS = 10;

export const ATTACHMENT_TYPE_VALUES = ["image", "video", "audio", "file"] as const;
export type AttachmentTypeValue = (typeof ATTACHMENT_TYPE_VALUES)[number];

export const ATTACHMENT_TYPES = [
  { value: "image", label: "Image" },
  { value: "video", label: "Video" },
  { value: "audio", label: "Audio" },
  { value: "file", label: "File (PDF)" },
] as const;

/** Instagram's own per-type caps — shown as a hint only; attachments are
 *  linked by URL here, not uploaded, so size isn't checked client-side. */
export const ATTACHMENT_SIZE_LIMITS: Record<AttachmentTypeValue, string> = {
  image: "png or jpeg, up to 8MB",
  video: "mp4, ogg, avi, mov or webm, up to 25MB",
  audio: "aac, m4a, wav or mp4, up to 25MB",
  file: "pdf, up to 25MB",
};

export const KEYWORD_MATCHES = ["specific", "any"] as const;

export const TRIGGER_TYPES = [
  "comment_keyword",
  "story_reply",
  "live_comment",
  "post_share",
  "dm_keyword",
] as const;
export type AutomationTriggerType = (typeof TRIGGER_TYPES)[number];

/** dm_keyword: allowed values of dm_repeat_after_days (null = once). */
export const DM_REPEAT_DAYS = [1, 7, 30] as const;
