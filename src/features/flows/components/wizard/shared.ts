import type { FlowStepInput } from "@/features/flows/actions";
import type { KeywordMatch } from "@/types";

export type { KeywordMatch };

export {
  ATTACHMENT_SIZE_LIMITS,
  ATTACHMENT_TYPES,
  BUTTON_LABEL_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DM_MAX_LENGTH as MESSAGE_MAX_LENGTH,
  MAX_BUTTONS,
  MAX_FOLLOWUP_DELAY_HOURS,
  PUBLIC_REPLY_MAX_LENGTH,
  PUBLIC_REPLY_SLOTS,
  WIZARD_MAX_KEYWORDS as MAX_KEYWORDS,
} from "@/features/automation/constants";

export const DEFAULT_PUBLIC_REPLY_MESSAGE = "Got it! Check your inbox 📩";

export const DEFAULT_PUBLIC_REPLY_MESSAGES = [
  "Got it! Check your inbox 📩",
  "Sent you a message! Check it out!",
  "Nice! Check your DMs!",
];

export interface FlowWizardAccountOption {
  id: string;
  label: string;
  handle: string;
}

/** "specific" targets one post, "any" every post of the account. */
export type MediaScope = "specific" | "any";

export function emptyStep(): FlowStepInput {
  return {
    step_order: 0,
    message_text: "",
    expects_reply: false,
    collects_email: false,
    intent_map: {},
    options: [],
    attachment_url: null,
    attachment_type: null,
    followup_enabled: false,
    followup_delay_hours: null,
    followup_message: null,
    buttons: [],
    button_card_title: "",
  };
}

export function attachmentFileName(url: string) {
  try {
    const name = new URL(url).pathname.split("/").pop();
    return name ? decodeURIComponent(name) : "attachment";
  } catch {
    return "attachment";
  }
}
