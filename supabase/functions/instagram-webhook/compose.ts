import type { AttachmentType, DmFlowStepOption, RuleButton } from "./types.ts";

/** Generic-template element titles are capped by Instagram; the card needs
 *  one even when the real copy lives in the text DM sent just before it. */
export const CARD_TITLE_MAX_LENGTH = 80;
export const CARD_SUBTITLE_MAX_LENGTH = 80;

/**
 * Delays up to this many seconds are waited out inside the webhook and sent
 * live, so the DM keeps its button card and its attachment and any Instagram
 * error is recorded on the execution. Longer delays go to scheduled_dms,
 * where the cron sweep sends them fire-and-forget.
 */
export const LIVE_SEND_MAX_DELAY_SECONDS = 10;

export const DEFAULT_CARD_TITLE = "Tap the button below 👇";
export const MESSAGE_SEND_MAX_LENGTH = 1000;

/**
 * Instagram shows buttons on a card with its own title and subtitle.
 *
 * With an authored subtitle (a real generic-template card: its own headline
 * and caption, e.g. alongside a product image), the card always carries that
 * title + subtitle and the DM text goes out as its own message beforehand —
 * the two are unrelated copy.
 *
 * Without one, the card doubles as the DM bubble: a message short enough to
 * fit goes out as ONE bubble (card copy = the DM text). Only a message too
 * long for both lines is sent as its own message first, with the configured
 * heading on the card beneath it.
 */
export function cardCopy(
  text: string,
  cardTitle: string | null,
  cardSubtitle?: string | null
) {
  const message = text.trim();
  const fallbackTitle = cardTitle?.trim() || DEFAULT_CARD_TITLE;
  const subtitle = cardSubtitle?.trim();

  if (subtitle) {
    return {
      title: fallbackTitle,
      subtitle: subtitle.slice(0, CARD_SUBTITLE_MAX_LENGTH),
      sendTextSeparately: true,
    };
  }

  if (!message) {
    return { title: fallbackTitle, subtitle: null, sendTextSeparately: false };
  }

  if (message.length <= CARD_TITLE_MAX_LENGTH) {
    return { title: message, subtitle: null, sendTextSeparately: false };
  }

  if (message.length <= CARD_TITLE_MAX_LENGTH + CARD_SUBTITLE_MAX_LENGTH) {
    const breakAt = message.lastIndexOf(" ", CARD_TITLE_MAX_LENGTH);
    const forcedBreak = breakAt <= 0;
    const splitAt = forcedBreak ? CARD_TITLE_MAX_LENGTH - 1 : breakAt;

    return {
      title: forcedBreak
        ? `${message.slice(0, splitAt).trim()}…`
        : message.slice(0, splitAt).trim(),
      subtitle: message.slice(forcedBreak ? splitAt : breakAt).trim().slice(0, CARD_SUBTITLE_MAX_LENGTH),
      sendTextSeparately: false,
    };
  }

  return { title: fallbackTitle, subtitle: null, sendTextSeparately: true };
}

/** Used when Instagram rejects the button card: the links still reach the
 *  recipient as text. */
export function buttonLinksText(buttons: RuleButton[]) {
  return buttons.map((button) => `${button.label}: ${button.url}`).join("\n");
}

/**
 * A private reply to a comment opens no messaging window: Instagram accepts
 * ONE message for it, and any second send fails with "outside of allowed
 * window" (error_subcode 2534022) until the commenter replies. So a comment-
 * triggered DM has to be a single message — reshape the content so the
 * existing text/card/attachment sequence produces exactly one.
 */
export function collapseToSingleMessage<
  T extends {
    text: string;
    buttons: RuleButton[];
    cardTitle?: string | null;
    cardSubtitle?: string | null;
    attachmentUrl: string | null;
    attachmentType: AttachmentType | null;
  },
>(input: T): T {
  if (input.buttons.length) {
    const copy = cardCopy(input.text, input.cardTitle ?? null, input.cardSubtitle);

    if (copy.sendTextSeparately && input.text.trim()) {
      return {
        ...input,
        text: `${input.text.trim()}\n\n${buttonLinksText(input.buttons)}`,
        buttons: [],
        cardSubtitle: null,
        attachmentUrl: null,
        attachmentType: null,
      };
    }

    const isImage = (input.attachmentType ?? "image") === "image";
    return isImage
      ? input
      : { ...input, attachmentUrl: null, attachmentType: null };
  }

  return input.attachmentUrl ? { ...input, text: "" } : input;
}

/** The Instagram message objects a delayed send is queued as: the text, the
 *  button card, then the attachment — the same sequence sendRuleOrStepMessage
 *  sends live. */
export function scheduledMessagePayloads(input: {
  text: string;
  buttons: RuleButton[];
  cardTitle: string | null;
  cardSubtitle?: string | null;
  defaultActionUrl?: string | null;
  attachmentUrl: string | null;
  attachmentType: AttachmentType | null;
  singleMessage?: boolean;
}): Record<string, unknown>[] {
  const {
    text,
    buttons,
    cardTitle,
    cardSubtitle,
    defaultActionUrl,
    attachmentUrl,
    attachmentType,
  } = input.singleMessage ? collapseToSingleMessage(input) : input;

  const cardImage =
    attachmentUrl && (attachmentType ?? "image") === "image" ? attachmentUrl : null;

  const copy = buttons.length ? cardCopy(text, cardTitle, cardSubtitle) : null;

  const payloads: Record<string, unknown>[] =
    !text.trim() || (copy && !copy.sendTextSeparately) ? [] : [{ text }];

  if (copy) {
    payloads.push({
      attachment: {
        type: "template",
        payload: {
          template_type: "generic",
          elements: [
            {
              title: copy.title,
              ...(copy.subtitle ? { subtitle: copy.subtitle } : {}),
              ...(cardImage ? { image_url: cardImage } : {}),
              ...(defaultActionUrl
                ? {
                    default_action: {
                      type: "web_url",
                      url: defaultActionUrl,
                    },
                  }
                : {}),
              buttons: buttons.slice(0, 3).map((button) => ({
                type: "web_url",
                url: button.url,
                title: button.label,
              })),
            },
          ],
        },
      },
    });
  }

  if (attachmentUrl && !(buttons.length && cardImage)) {
    payloads.push({
      attachment: {
        type: attachmentType ?? "image",
        payload: { url: attachmentUrl, is_reusable: true },
      },
    });
  }

  return payloads;
}

/** Instagram threads a reply to the commenter only when it opens with their
 *  handle, the way a manual reply typed in the app does. */
export function withCommenterMention(message: string, username: string | undefined) {
  if (!username) return message;

  const handle = `@${username}`;
  return message.includes(handle) ? message : `${handle} ${message}`;
}

/** Rotating a few wordings at random keeps public replies from reading like a
 *  bot posting the same line under every comment. Shared by automation_rules
 *  and dm_flows. */
export function pickPublicReply(entity: {
  public_reply_messages: string[] | null;
  public_reply_message: string | null;
}) {
  const messages = (entity.public_reply_messages ?? []).filter(
    (message) => message.trim().length > 0
  );

  if (messages.length === 0) return entity.public_reply_message;

  return messages[Math.floor(Math.random() * messages.length)];
}

/** Appends the numbered list a step's options describe within Instagram's 1000-char limit. */
export function withOptionsList(messageText: string, options: DmFlowStepOption[]) {
  if (options.length === 0) return messageText;
  const list = options.map((option, i) => `${i + 1}. ${option.label}`).join("\n");
  const separator = "\n\n";
  const budget = MESSAGE_SEND_MAX_LENGTH - separator.length - list.length;
  const text = budget > 0 ? messageText.slice(0, budget) : "";
  return `${text}${separator}${list}`;
}
