"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { parseFormData, requiredText } from "@/lib/validation/zod";

export type ContactMessageState = { error: string } | { success: true } | undefined;

const contactMessageSchema = z.object({
  name: requiredText("Enter your name.").refine((v) => v.length <= 120, {
    message: "Name must be 120 characters or fewer.",
  }),
  email: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim().toLowerCase())
    .pipe(
      z
        .email({ error: "Enter a valid email address." })
        .max(254, { error: "Email must be 254 characters or fewer." })
    ),
  phone: requiredText("Enter your phone number.").refine((v) => v.length <= 40, {
    message: "Phone number must be 40 characters or fewer.",
  }),
  message: requiredText("Tell us a bit about what you need.").refine(
    (v) => v.length <= 4000,
    { message: "Message must be 4,000 characters or fewer." }
  ),
});

export async function submitContactMessage(
  _prevState: ContactMessageState,
  formData: FormData
): Promise<ContactMessageState> {
  const parsed = parseFormData(contactMessageSchema, formData);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const requestHeaders = await headers();
  const ip = getClientIp(requestHeaders);
  const rate = checkRateLimit("contact", ip, { limit: 5, windowMs: 10 * 60_000 });
  if (!rate.allowed) {
    return { error: "Too many messages sent. Please wait a few minutes and try again." };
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
