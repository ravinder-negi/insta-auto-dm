import { z } from "zod";
import {
  ATTACHMENT_TYPE_VALUES,
  BUTTON_LABEL_MAX_LENGTH,
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DM_MAX_LENGTH,
  MAX_BUTTONS,
  MAX_FLOW_STEP_OPTIONS,
  MAX_FLOW_STEPS,
  MAX_FOLLOWUP_DELAY_HOURS,
  PUBLIC_REPLY_MAX_LENGTH,
  SERVER_MAX_KEYWORDS,
} from "./constants";

/** Validates an absolute `https://` URL using `new URL` (no whitespace, valid host). */
export function isHttpsUrl(value: string): boolean {
  if (!value || /\s/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function httpsUrlSchema(message = "Must be a valid https:// URL.") {
  return z
    .string()
    .transform((v) => v.trim())
    .refine((v) => isHttpsUrl(v), { message });
}

export const automationButtonSchema = z.object({
  label: z
    .string({ error: "Every button needs a label." })
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, { message: "Every button needs a label and a link." })
    .refine((v) => v.length <= BUTTON_LABEL_MAX_LENGTH, {
      message: `Button labels must be ${BUTTON_LABEL_MAX_LENGTH} characters or fewer.`,
    }),
  url: z
    .string({ error: "Every button needs a link." })
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, { message: "Every button needs a label and a link." })
    .refine((v) => isHttpsUrl(v), {
      message: "Button links must be valid https:// URLs.",
    }),
});

export const automationButtonsArraySchema = z
  .array(automationButtonSchema)
  .transform((buttons) => buttons.slice(0, MAX_BUTTONS));

export const attachmentTypeSchema = z.enum(ATTACHMENT_TYPE_VALUES);

/** Trims, drops blanks, and removes case-insensitive duplicates, preserving first casing. */
export function dedupeTrimmedList(items: Iterable<unknown>, limit: number): string[] {
  const seen = new Set<string>();
  const values: string[] = [];

  for (const raw of items) {
    if (typeof raw !== "string") continue;
    const value = raw.trim();
    if (!value) continue;

    const key = value.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    values.push(value);
    if (values.length === limit) break;
  }

  return values;
}

/** Parses a JSON-encoded string array safely (returns an error on malformed JSON or non-array). */
export function parseJsonStringArray(
  raw: string,
  invalidMessage: string,
  limit = SERVER_MAX_KEYWORDS
): { ok: true; items: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || "[]");
  } catch {
    return { ok: false, error: invalidMessage };
  }

  const checked = z.array(z.string()).safeParse(parsed);
  if (!checked.success) {
    return { ok: false, error: invalidMessage };
  }

  return { ok: true, items: dedupeTrimmedList(checked.data, limit) };
}

export const flowStepOptionSchema = z.object({
  label: z.string().optional().default(""),
  target_step_order: z.number().int().nullable().optional().default(null),
});

export const flowIntentMapSchema = z
  .object({
    yes: z
      .number()
      .int()
      .nullable()
      .optional()
      .transform((v) => v ?? undefined),
    no: z
      .number()
      .int()
      .nullable()
      .optional()
      .transform((v) => v ?? undefined),
    default: z
      .number()
      .int()
      .nullable()
      .optional()
      .transform((v) => v ?? undefined),
  })
  .optional()
  .default({ yes: undefined, no: undefined, default: undefined });

export const flowStepSchema = z
  .object({
    step_order: z.number().int().optional(),
    message_text: z
      .string({ error: "Every step needs a message." })
      .transform((v) => v.trim())
      .refine((v) => v.length > 0, { message: "Every step needs a message." })
      .refine((v) => v.length <= DM_MAX_LENGTH, {
        message: `Each step message must be ${DM_MAX_LENGTH} characters or fewer.`,
      }),
    expects_reply: z.boolean().optional().default(false),
    collects_email: z.boolean().optional().default(false),
    intent_map: flowIntentMapSchema,
    options: z.array(flowStepOptionSchema).max(MAX_FLOW_STEP_OPTIONS).optional().default([]),
    attachment_url: z
      .string()
      .nullable()
      .optional()
      .transform((v) => {
        const trimmed = (v ?? "").trim();
        return trimmed.length > 0 ? trimmed : null;
      })
      .refine((v) => v === null || isHttpsUrl(v), {
        message: "Attachment URL must be a valid https:// link.",
      }),
    attachment_type: z.string().nullable().optional().default(null),
    followup_enabled: z.boolean().optional().default(false),
    followup_delay_hours: z.number().nullable().optional().default(null),
    followup_message: z
      .string()
      .nullable()
      .optional()
      .transform((v) => {
        const trimmed = (v ?? "").trim();
        return trimmed.length > 0 ? trimmed : null;
      })
      .refine((v) => v === null || v.length <= DM_MAX_LENGTH, {
        message: `Follow-up messages must be ${DM_MAX_LENGTH} characters or fewer.`,
      }),
    buttons: automationButtonsArraySchema.optional().default([]),
    button_card_title: z
      .string()
      .nullable()
      .optional()
      .transform((v) => {
        const trimmed = (v ?? "").trim().slice(0, CARD_TITLE_MAX_LENGTH);
        return trimmed.length > 0 ? trimmed : null;
      }),
  })
  .superRefine((step, ctx) => {
    if (step.expects_reply && step.followup_enabled) {
      if (
        step.followup_delay_hours === null ||
        !Number.isFinite(step.followup_delay_hours) ||
        step.followup_delay_hours <= 0 ||
        !step.followup_message
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Follow-up needs both a delay (hours) and a reminder message.",
        });
        return;
      }
      if (step.followup_delay_hours > MAX_FOLLOWUP_DELAY_HOURS) {
        ctx.addIssue({
          code: "custom",
          message: `Follow-up delays can be at most ${MAX_FOLLOWUP_DELAY_HOURS} hours.`,
        });
        return;
      }
    }

    if (
      step.expects_reply &&
      !step.collects_email &&
      step.options.length > 0 &&
      step.options.some((option) => !option.label.trim())
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Every option needs a label.",
      });
    }
  });

export const flowStepsArraySchema = z
  .array(flowStepSchema, { error: "Invalid step data." })
  .min(1, { message: "A flow needs at least one step." })
  .max(MAX_FLOW_STEPS, { message: `A flow can have at most ${MAX_FLOW_STEPS} steps.` });

export const publicReplyMessageSchema = z
  .string()
  .refine((v) => v.length <= PUBLIC_REPLY_MAX_LENGTH, {
    message: `Each comment response must be ${PUBLIC_REPLY_MAX_LENGTH} characters or fewer.`,
  });

export const dmCopyLengthSchema = z
  .string()
  .refine((v) => v.length <= DM_MAX_LENGTH, {
    message: `DM messages must be ${DM_MAX_LENGTH} characters or fewer.`,
  });

export const cardTitleSchema = z
  .string()
  .transform((v) => v.trim().slice(0, CARD_TITLE_MAX_LENGTH));

export const cardSubtitleSchema = z
  .string()
  .transform((v) => v.trim().slice(0, CARD_SUBTITLE_MAX_LENGTH));
