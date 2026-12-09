"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit } from "@/lib/billing/limits";
import {
  formBoolean,
  optionalHttpUrlSchema,
  parseFormData,
} from "@/lib/validation/zod";

export type ProfileFormState = { error: string } | { success: true } | undefined;

const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])?$/;

// Every top-level route (a profile at /<username> with one of these names
// would never be reachable), plus a few names that look official.
const RESERVED_USERNAMES = new Set([
  "dashboard",
  "login",
  "signup",
  "auth",
  "api",
  "forgot-password",
  "reset-password",
  "onboarding",
  "contact",
  "privacy",
  "terms",
  "data-deletion",
  "favicon.ico",
  "admin",
  "www",
]);

const profileSchema = z
  .object({
    username: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim().toLowerCase())
      .refine((v) => v.length > 0 && USERNAME_PATTERN.test(v), {
        message:
          "Username must be 3-30 characters: lowercase letters, numbers, underscores, or hyphens.",
      })
      .refine((v) => !RESERVED_USERNAMES.has(v), {
        message: "That username is reserved.",
      }),
    display_name: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim()),
    bio: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim())
      .refine((v) => v.length <= 280, {
        message: "Bio must be 280 characters or fewer.",
      }),
    avatar_url: optionalHttpUrlSchema("Profile photo must be an uploaded image."),
    is_published: formBoolean,
  })
  .refine((data) => !data.is_published || data.display_name.length > 0, {
    message: "Add a display name before publishing your profile.",
  });

export async function updateProfile(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const parsed = parseFormData(profileSchema, formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const {
    username: usernameRaw,
    display_name: displayName,
    bio,
    avatar_url: avatarUrl,
    is_published: isPublished,
  } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not signed in." };
  }

  const limitCheck = await checkPlanLimit(user.id, "profile");
  if (!limitCheck.allowed) {
    return { error: limitCheck.error };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      username: usernameRaw,
      display_name: displayName || null,
      bio: bio || null,
      avatar_url: avatarUrl || null,
      is_published: isPublished,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { error: "That username is already taken." };
    }
    return { error: error.message };
  }

  revalidatePath("/dashboard/profile");
  revalidatePath(`/${usernameRaw}`);
  return { success: true };
}
