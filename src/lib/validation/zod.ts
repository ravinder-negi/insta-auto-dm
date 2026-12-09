import { z } from "zod";
import { isHttpUrl, normalizeHexColor } from "./fields";

/** Required non-empty trimmed string. */
export function requiredText(message = "This field is required.") {
  return z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => v.length > 0, { message });
}

/** Optional trimmed string that normalizes empty strings to `null`. */
export const optionalNullableText = z
  .string()
  .optional()
  .transform((v) => {
    const trimmed = (v ?? "").trim();
    return trimmed.length > 0 ? trimmed : null;
  });

/** Absolute http(s) URL validated with `isHttpUrl`. */
export function httpUrlSchema(
  message = "URL must be a valid http:// or https:// link."
) {
  return z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => isHttpUrl(v), { message });
}

/** Optional http(s) URL: empty strings become `null`, non-empty must pass `isHttpUrl`. */
export function optionalHttpUrlSchema(
  message = "URL must be a valid http:// or https:// link."
) {
  return z
    .string()
    .optional()
    .transform((v) => {
      const trimmed = (v ?? "").trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((v) => v === null || isHttpUrl(v), { message });
}

/** Six-digit lowercase hex color normalized via `normalizeHexColor`. */
export function hexColorSchema(message = "Enter a valid hex color.") {
  return z
    .string()
    .transform((v) => normalizeHexColor(v))
    .refine((v): v is string => v !== null, { message });
}

/** Parses HTML checkbox / FormData boolean values ("on", "true", boolean). */
export const formBoolean = z
  .unknown()
  .transform((v) => v === "on" || v === "true" || v === true);

/**
 * Validates a `FormData` payload against a Zod object schema and returns a
 * discriminated result matching the repo's server-action conventions.
 */
export function parseFormData<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  formData: FormData
): { ok: true; data: z.output<TSchema> } | { ok: false; error: string } {
  const raw: Record<string, FormDataEntryValue> = {};
  for (const [key, value] of formData.entries()) {
    raw[key] = value;
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      error: result.error.issues[0]?.message ?? "Invalid form input.",
    };
  }

  return { ok: true, data: result.data };
}
