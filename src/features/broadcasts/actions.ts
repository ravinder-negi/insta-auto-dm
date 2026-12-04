"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit } from "@/lib/billing/limits";
import {
  BUTTON_LABEL_MAX_LENGTH,
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DEFAULT_CARD_TITLE,
  DM_MAX_LENGTH,
  MAX_BUTTONS,
  type RuleButtonValue,
} from "@/features/rules/components/wizard/shared";

export type BroadcastFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true; count: number }
  | undefined;

function readBroadcastButtons(formData: FormData): RuleButtonValue[] | { error: string } {
  const raw = String(formData.get("buttons") ?? "").trim();
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Buttons could not be read. Please re-add them." };
  }

  if (!Array.isArray(parsed)) return [];

  const buttons: RuleButtonValue[] = [];
  for (const entry of parsed.slice(0, MAX_BUTTONS)) {
    const label = String((entry as RuleButtonValue)?.label ?? "").trim();
    const url = String((entry as RuleButtonValue)?.url ?? "").trim();

    if (!label || !url) {
      return { error: "Every button needs a label and a link." };
    }
    if (label.length > BUTTON_LABEL_MAX_LENGTH) {
      return {
        error: `Button labels must be ${BUTTON_LABEL_MAX_LENGTH} characters or fewer.`,
      };
    }
    if (!/^https:\/\/\S+$/.test(url)) {
      return { error: "Button links must be valid https:// URLs." };
    }

    buttons.push({ label, url });
  }

  return buttons;
}

export async function getAudienceCount(accountId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("broadcast_audience_count", {
    p_instagram_account_id: accountId,
  });
  if (error) return 0;
  return (data as number) ?? 0;
}

export async function createBroadcast(
  _prev: BroadcastFormState,
  formData: FormData
): Promise<BroadcastFormState> {
  const name = String(formData.get("name") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const accountId = String(formData.get("instagram_account_id") ?? "").trim();
  const format = String(formData.get("format") ?? "text").trim();
  const cardTitleRaw = String(formData.get("card_title") ?? "")
    .trim()
    .slice(0, CARD_TITLE_MAX_LENGTH);
  const cardSubtitle = String(formData.get("card_subtitle") ?? "")
    .trim()
    .slice(0, CARD_SUBTITLE_MAX_LENGTH);
  const cardImageUrl = String(formData.get("card_image_url") ?? "").trim();
  const defaultActionUrl = String(formData.get("default_action_url") ?? "").trim();

  if (!name) return { error: "Name is required." };
  if (!accountId) return { error: "Select an Instagram account." };

  const buttons = readBroadcastButtons(formData);
  if ("error" in buttons) return { error: buttons.error };

  const isCard = format === "card";
  if (isCard && buttons.length === 0) {
    return { error: "Add at least one button to the card." };
  }
  if (!isCard && buttons.length === 0 && !message) {
    return { error: "Message is required." };
  }
  if (message.length > DM_MAX_LENGTH) {
    return { error: `Message must be ${DM_MAX_LENGTH} characters or fewer.` };
  }

  const cardTitle =
    buttons.length > 0 ? cardTitleRaw || DEFAULT_CARD_TITLE : null;

  if (isCard && !cardTitleRaw) {
    return { error: "Give the card a heading." };
  }
  if (cardImageUrl && !/^https:\/\/\S+$/.test(cardImageUrl)) {
    return { error: "Card image must be a valid https:// URL." };
  }
  if (defaultActionUrl && !/^https:\/\/\S+$/.test(defaultActionUrl)) {
    return { error: "Card tap link must be a valid https:// URL." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "broadcasts");
  if (!limitCheck.allowed) {
    return { error: limitCheck.error, code: limitCheck.code };
  }

  const audienceCount = await getAudienceCount(accountId);
  if (audienceCount > 0) {
    const dmQuota = await checkPlanLimit(user.id, "monthly_dms", {
      needed: audienceCount,
    });
    if (!dmQuota.allowed) {
      return { error: dmQuota.error, code: dmQuota.code };
    }
  }

  // Insert draft broadcast.
  const { data: broadcast, error: insertError } = await supabase
    .from("broadcast_dms")
    .insert({
      instagram_account_id: accountId,
      name,
      message: isCard ? "" : message,
      buttons,
      card_title: cardTitle,
      card_subtitle: isCard && cardSubtitle ? cardSubtitle : null,
      card_image_url: isCard && cardImageUrl ? cardImageUrl : null,
      default_action_url: isCard && defaultActionUrl ? defaultActionUrl : null,
    })
    .select("id")
    .single();

  if (insertError || !broadcast) {
    return { error: insertError?.message ?? "Failed to create broadcast." };
  }

  // Queue sends via DB function.
  const { data: count, error: sendError } = await supabase.rpc("send_broadcast", {
    p_broadcast_id: broadcast.id,
  });

  if (sendError) {
    // Clean up the draft if queuing failed.
    await supabase.from("broadcast_dms").delete().eq("id", broadcast.id);
    return { error: sendError.message };
  }

  revalidatePath("/dashboard/broadcasts");
  return { ok: true, count: (count as number) ?? 0 };
}

export async function deleteBroadcast(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("broadcast_dms")
    .delete()
    .eq("id", id)
    .eq("status", "draft"); // only drafts can be deleted from UI

  if (error) return { error: error.message };
  revalidatePath("/dashboard/broadcasts");
  return {};
}
