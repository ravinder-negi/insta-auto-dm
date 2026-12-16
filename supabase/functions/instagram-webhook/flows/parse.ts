import type { DmFlowStepOption } from "../types.ts";

const YES_WORDS = new Set([
  "yes", "yeah", "yep", "yup", "sure", "ok", "okay", "k", "y",
  "definitely", "absolutely", "please", "of course",
]);
const NO_WORDS = new Set([
  "no", "nope", "nah", "n", "not now", "never", "no thanks",
]);

export function matchIntent(text: string): "yes" | "no" | "default" {
  const normalized = text.trim().toLowerCase();
  if (YES_WORDS.has(normalized)) return "yes";
  if (NO_WORDS.has(normalized)) return "no";
  return "default";
}

export function matchOption(
  text: string,
  options: DmFlowStepOption[]
): DmFlowStepOption | undefined {
  const normalized = text.trim().toLowerCase();
  const numeric = normalized.match(/^\d+/)?.[0];

  if (numeric) {
    const index = Number(numeric) - 1;
    if (index >= 0 && index < options.length) return options[index];
  }

  const exact = options.find((option) => option.label.trim().toLowerCase() === normalized);
  if (exact) return exact;

  if (normalized.length < 2) return undefined;
  return options.find((option) => option.label.trim().toLowerCase().includes(normalized));
}

export function optionRetryMessage(options: DmFlowStepOption[]) {
  const range = options.length === 1 ? "1" : `1-${options.length}`;
  return `Sorry, didn't catch that — reply with ${range} to pick an option.`;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const EMAIL_RETRY_MESSAGE =
  "That doesn't look like a valid email — reply with your email address to continue.";

const ALLOWED_TLDS = new Set([
  "com", "net", "org", "info", "biz", "name", "pro", "io", "co", "ai",
  "dev", "app", "xyz", "online", "site", "tech", "store", "cloud", "me",
  "tv", "cc", "edu", "gov", "mil",
  "in", "us", "uk", "ca", "au", "de", "fr", "jp", "cn", "br", "ru",
  "za", "nl", "es", "it", "mx", "sg", "ae", "sa", "ng", "id", "pk",
  "bd", "np", "lk", "ph", "my", "th", "vn", "kr", "tw", "hk", "nz",
  "ie", "se", "no", "dk", "fi", "pl", "pt", "gr", "tr", "il", "eg",
  "ke", "ch", "at", "be", "cz", "hu", "ro", "bg", "sk", "ua",
]);

export function hasAllowedTld(email: string): boolean {
  const domain = email.split("@")[1] ?? "";
  const tld = domain.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_TLDS.has(tld);
}

/** Pulls the shared post/reel media id out of an inbound DM attachment payload. */
export function extractSharedMediaId(payload: Record<string, unknown> | undefined): string | null {
  if (!payload) return null;

  for (const key of [
    "ig_post_media_id",
    "ig_reel_media_id",
    "media_id",
    "reel_video_id",
    "video_id",
    "id",
  ]) {
    const value = payload[key];
    if (typeof value === "string" && value) return value;
  }

  return null;
}

/** Pulls the shortcode out of a post/reel permalink. */
export function extractShortcode(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/(?:p|reel|tv)\/([^/?#]+)/);
  return match ? match[1] : null;
}
