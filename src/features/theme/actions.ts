"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit, checkThemePlanFeatures } from "@/lib/billing/limits";
import { normalizeHexColor } from "@/lib/validation/fields";
import type { ThemeButtonStyle, ThemeFont, ThemeLayout, ThemeTemplate } from "@/types";

export type ThemeFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { success: true }
  | undefined;

const THEME_FONTS: ThemeFont[] = ["sans", "serif", "mono"];
const THEME_BUTTON_STYLES: ThemeButtonStyle[] = ["pill", "rounded", "square"];
const THEME_LAYOUTS: ThemeLayout[] = ["center", "left"];
const THEME_TEMPLATES: ThemeTemplate[] = ["original", "centered", "noir"];

export async function updateTheme(
  _prevState: ThemeFormState,
  formData: FormData
): Promise<ThemeFormState> {
  const themeFont = String(formData.get("theme_font") ?? "");
  const themeButtonStyle = String(formData.get("theme_button_style") ?? "");
  const themeLayout = String(formData.get("theme_layout") ?? "");
  const themeTemplate = String(formData.get("theme_template") ?? "");
  const brandColor = String(formData.get("brand_color") ?? "").trim();

  if (!THEME_FONTS.includes(themeFont as ThemeFont)) {
    return { error: "Invalid font." };
  }
  if (!THEME_BUTTON_STYLES.includes(themeButtonStyle as ThemeButtonStyle)) {
    return { error: "Invalid button style." };
  }
  if (!THEME_LAYOUTS.includes(themeLayout as ThemeLayout)) {
    return { error: "Invalid layout." };
  }
  if (!THEME_TEMPLATES.includes(themeTemplate as ThemeTemplate)) {
    return { error: "Invalid template." };
  }
  const normalizedBrandColor = brandColor ? normalizeHexColor(brandColor) : null;
  if (brandColor && !normalizedBrandColor) {
    return { error: "Brand color must be a hex value like #6366f1." };
  }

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
