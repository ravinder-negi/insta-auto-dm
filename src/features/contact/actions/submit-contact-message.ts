"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseFormData, requiredText } from "@/lib/validation/zod";

export type ContactMessageState = { error: string } | { success: true } | undefined;

const contactMessageSchema = z.object({
  name: requiredText("Enter your name."),
  email: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim().toLowerCase())
    .pipe(z.email({ error: "Enter a valid email address." })),
  phone: requiredText("Enter your phone number."),
  message: requiredText("Tell us a bit about what you need."),
});

export async function submitContactMessage(
  _prevState: ContactMessageState,
  formData: FormData
): Promise<ContactMessageState> {
  const parsed = parseFormData(contactMessageSchema, formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("contact_messages")
    .insert(parsed.data);

  if (error) {
    return { error: "Something went wrong. Try again." };
  }

  return { success: true };
}
