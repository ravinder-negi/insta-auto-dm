"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit, checkThemePlanFeatures } from "@/lib/billing/limits";
import { normalizeHexColor } from "@/lib/validation/fields";
import { parseFormData } from "@/lib/validation/zod";
import type { ThemeButtonStyle, ThemeFont, ThemeLayout, ThemeTemplate } from "@/types";

export type ThemeFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { success: true }
  | undefined;

const THEME_FONTS = ["sans", "serif", "mono"] as const satisfies readonly ThemeFont[];
const THEME_BUTTON_STYLES = ["pill", "rounded", "square"] as const satisfies readonly ThemeButtonStyle[];
const THEME_LAYOUTS = ["center", "left"] as const satisfies readonly ThemeLayout[];
const THEME_TEMPLATES = ["original", "centered", "noir"] as const satisfies readonly ThemeTemplate[];

const themeSchema = z.object({
  theme_font: z.enum(THEME_FONTS, { error: "Invalid font." }),
  theme_button_style: z.enum(THEME_BUTTON_STYLES, { error: "Invalid button style." }),
  theme_layout: z.enum(THEME_LAYOUTS, { error: "Invalid layout." }),
  theme_template: z.enum(THEME_TEMPLATES, { error: "Invalid template." }),
  brand_color: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => v === "" || normalizeHexColor(v) !== null, {
      message: "Brand color must be a hex value like #6366f1.",
    })
    .transform((v) => (v ? normalizeHexColor(v) : null)),
});

export async function updateTheme(
  _prevState: ThemeFormState,
  formData: FormData
): Promise<ThemeFormState> {
  const parsed = parseFormData(themeSchema, formData);
  if (!parsed.ok) return { error: parsed.error };

  const {
    theme_font: themeFont,
    theme_button_style: themeButtonStyle,
    theme_layout: themeLayout,
    theme_template: themeTemplate,
    brand_color: normalizedBrandColor,
  } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "theme");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkThemePlanFeatures(user.id, {
    theme_template: themeTemplate,
    theme_font: themeFont,
    brand_color: normalizedBrandColor,
  });
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { error } = await supabase
    .from("profiles")
    .update({
      theme_font: themeFont,
      theme_button_style: themeButtonStyle,
      theme_layout: themeLayout,
      theme_template: themeTemplate,
      brand_color: normalizedBrandColor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/theme");
  revalidatePath("/[username]", "page");
  return { success: true };
}
