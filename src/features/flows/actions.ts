"use server";

import { revalidatePath } from "next/cache";
import { actionErr, actionOk, type ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/server";
import { checkFlowPlanFeatures, checkPlanLimit } from "@/lib/billing/limits";
import { getLinkInBioOptions } from "@/lib/linkInBio/getLinkInBioOptions";
import type { DmFlowIntentMap, DmFlowStepOption, KeywordMatch, LinkInBioOptions } from "@/types";
import type { FlowWizardInitialValues } from "@/features/flows/components/wizard/FlowWizard";
import { isValidStepTarget } from "@/features/flows/components/wizard/stepOps";
import {
  ATTACHMENT_TYPE_VALUES,
  MAX_BUTTONS,
  MAX_PUBLIC_REPLIES,
  PUBLIC_REPLY_MAX_LENGTH,
  SERVER_MAX_KEYWORDS,
  type AttachmentTypeValue,
} from "@/features/automation/constants";
import {
  flowStepsArraySchema,
  parseJsonStringArray,
  publicReplyMessageSchema,
} from "@/features/automation/validation";

export type FlowFormState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true }
  | undefined;

export interface FlowStepButtonInput {
  label: string;
  url: string;
}

export interface FlowStepInput {
  step_order: number;
  message_text: string;
  expects_reply: boolean;
  collects_email: boolean;
  intent_map: DmFlowIntentMap;
  options: DmFlowStepOption[];
  attachment_url: string | null;
  attachment_type: AttachmentTypeValue | null;
  followup_enabled: boolean;
  followup_delay_hours: number | null;
  followup_message: string | null;
  /** Only sent when this is the flow's last step — see StepsStep.tsx. */
  buttons: FlowStepButtonInput[];
  button_card_title: string | null;
}

interface FlowFields {
  instagram_account_id: string;
  name: string;
  keyword_match: KeywordMatch;
  keywords: string[];
  excluded_keywords: string[];
  /** Legacy single-keyword column, kept in sync with keywords[0]. */
  trigger_keyword: string | null;
  instagram_media_id: string | null;
  send_public_reply: boolean;
  public_reply_messages: string[];
  /** Legacy single-reply column, kept in sync with public_reply_messages[0]. */
  public_reply_message: string | null;
  steps: FlowStepInput[];
}

function readFlowFields(
  formData: FormData
): { ok: true; fields: FlowFields } | { ok: false; error: string } {
  const instagramAccountId = String(formData.get("instagram_account_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const instagramMediaIdRaw = String(formData.get("instagram_media_id") ?? "").trim();
  const sendPublicReply = formData.get("send_public_reply") === "on";
  const stepsRaw = String(formData.get("steps") ?? "");

  const keywordMatchRaw = String(formData.get("keyword_match") ?? "specific");
  const keywordMatch: KeywordMatch = keywordMatchRaw === "any" ? "any" : "specific";

  const keywordsParsed = parseJsonStringArray(
    String(formData.get("keywords") ?? "[]"),
    "Invalid keyword data.",
    SERVER_MAX_KEYWORDS
  );
  if (!keywordsParsed.ok) return { ok: false, error: keywordsParsed.error };
  const keywords = keywordsParsed.items;

  const excludedParsed = parseJsonStringArray(
    String(formData.get("excluded_keywords") ?? "[]"),
    "Invalid excluded keyword data.",
    SERVER_MAX_KEYWORDS
  );
  if (!excludedParsed.ok) return { ok: false, error: excludedParsed.error };
  const excludedKeywords = excludedParsed.items;

  const repliesParsed = parseJsonStringArray(
    String(formData.get("public_reply_messages") ?? "[]"),
    "Invalid public reply data.",
    MAX_PUBLIC_REPLIES
  );
  if (!repliesParsed.ok) return { ok: false, error: repliesParsed.error };
  const publicReplyMessages = repliesParsed.items;

  if (!instagramAccountId || !name) {
    return {
      ok: false,
      error: "Account and name are required.",
    };
  }

  if (keywordMatch === "specific" && keywords.length === 0) {
    return {
      ok: false,
      error: "Add at least one trigger keyword, or switch to 'Any comment'.",
    };
  }

  if (sendPublicReply && publicReplyMessages.length === 0) {
    return {
      ok: false,
      error: "At least one public reply message is required when 'Auto-Reply to comments' is on.",
    };
  }

  if (
    sendPublicReply &&
    publicReplyMessages.some((message) => !publicReplyMessageSchema.safeParse(message).success)
  ) {
    return {
      ok: false,
      error: `Each comment response must be ${PUBLIC_REPLY_MAX_LENGTH} characters or fewer.`,
    };
  }

  let parsedStepsJson: unknown;
  try {
    parsedStepsJson = JSON.parse(stepsRaw);
  } catch {
    return { ok: false, error: "Invalid step data." };
  }

  const stepsCheck = flowStepsArraySchema.safeParse(parsedStepsJson);
  if (!stepsCheck.success) {
    return {
      ok: false,
      error: stepsCheck.error.issues[0]?.message ?? "Invalid step data.",
    };
  }
  const steps = stepsCheck.data;

  return {
    ok: true,
    fields: {
      instagram_account_id: instagramAccountId,
      name,
      keyword_match: keywordMatch,
      keywords,
      excluded_keywords: excludedKeywords,
      trigger_keyword: keywords[0] ?? null,
      instagram_media_id: instagramMediaIdRaw || null,
      send_public_reply: sendPublicReply,
      public_reply_messages: sendPublicReply ? publicReplyMessages : [],
      public_reply_message: sendPublicReply ? (publicReplyMessages[0] ?? null) : null,
      steps: steps.map((step, index) => {
        const hasOptions =
          step.expects_reply &&
          !step.collects_email &&
          step.options.some((option) => option.label.trim());

        return {
          step_order: index + 1,
          message_text: step.message_text,
          expects_reply: Boolean(step.expects_reply),
          collects_email: step.expects_reply ? Boolean(step.collects_email) : false,
          intent_map: validIntentMap(
            step.expects_reply
              ? step.collects_email
                ? { yes: step.intent_map?.yes }
                : hasOptions
                  ? {}
                  : (step.intent_map ?? {})
              : {},
            steps.length
          ),
          options: hasOptions
            ? step.options
                .filter((option) => option.label.trim())
                .map((option) => ({
                  label: option.label.trim(),
                  target_step_order: isValidStepTarget(option.target_step_order, steps.length)
                    ? option.target_step_order
                    : null,
                }))
            : [],
          attachment_url: step.attachment_url,
          attachment_type: step.attachment_url
            ? (ATTACHMENT_TYPE_VALUES.includes(step.attachment_type as AttachmentTypeValue)
                ? (step.attachment_type as AttachmentTypeValue)
                : "image")
            : null,
          followup_enabled: step.expects_reply ? Boolean(step.followup_enabled) : false,
          followup_delay_hours:
            step.expects_reply && step.followup_enabled ? step.followup_delay_hours : null,
          followup_message:
            step.expects_reply && step.followup_enabled
              ? step.followup_message
              : null,
          buttons: step.buttons.slice(0, MAX_BUTTONS),
          button_card_title: step.button_card_title,
        };
      }),
    },
  };
}

/** Drops branch targets that don't name an existing step (they'd otherwise be
 *  stored verbatim and send the conversation nowhere). */
function validIntentMap(intentMap: DmFlowIntentMap, stepCount: number): DmFlowIntentMap {
  const next: DmFlowIntentMap = {};
  for (const key of ["yes", "no", "default"] as const) {
    const target = intentMap[key];
    if (isValidStepTarget(target, stepCount)) next[key] = target;
  }
  return next;
}

/** Replaces a flow's steps in one transaction (see replace_flow_steps): a
 *  failed insert leaves the old steps in place instead of none. */
async function replaceSteps(
  supabase: Awaited<ReturnType<typeof createClient>>,
  flowId: string,
  steps: FlowStepInput[]
) {
  const { error } = await supabase.rpc("replace_flow_steps", {
    p_flow_id: flowId,
    p_steps: steps.map((step) => ({
      step_order: step.step_order,
      message_text: step.message_text,
      expects_reply: step.expects_reply,
      collects_email: step.collects_email,
      attachment_url: step.attachment_url,
      attachment_type: step.attachment_type,
      followup_enabled: step.followup_enabled,
      followup_delay_hours: step.followup_delay_hours,
      followup_message: step.followup_message,
      intent_map: step.intent_map,
      options: step.options,
      buttons: step.buttons,
      button_card_title: step.button_card_title,
    })),
  });
  return error;
}

async function createFlowCore(formData: FormData): Promise<FlowFormState> {
  const parsed = readFlowFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "flows");
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkFlowPlanFeatures(user.id, parsed.fields);
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { data: flow, error } = await supabase
    .from("dm_flows")
    .insert({
      instagram_account_id: parsed.fields.instagram_account_id,
      name: parsed.fields.name,
      keyword_match: parsed.fields.keyword_match,
      keywords: parsed.fields.keywords,
      excluded_keywords: parsed.fields.excluded_keywords,
      trigger_keyword: parsed.fields.trigger_keyword,
      instagram_media_id: parsed.fields.instagram_media_id,
      send_public_reply: parsed.fields.send_public_reply,
      public_reply_messages: parsed.fields.public_reply_messages,
      public_reply_message: parsed.fields.public_reply_message,
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !flow) {
    return { error: error?.message ?? "Failed to create flow." };
  }

  const stepsError = await replaceSteps(supabase, flow.id, parsed.fields.steps);
  if (stepsError) {
    // Don't leave an active flow with no steps behind (it would swallow
    // matching comments), nor a duplicate when the user retries.
    await supabase.from("dm_flows").delete().eq("id", flow.id);
    return { error: stepsError.message };
  }

  revalidatePath("/dashboard/flows");
  return { ok: true };
}

/** Used by the "New flow" modal — reports success back so the modal can close
 *  itself instead of navigating away. */
export async function createFlow(
  _prevState: FlowFormState,
  formData: FormData
): Promise<FlowFormState> {
  return createFlowCore(formData);
}

async function updateFlowCore(id: string, formData: FormData): Promise<FlowFormState> {
  const parsed = readFlowFields(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "flows", { featureOnly: true });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const featureCheck = await checkFlowPlanFeatures(user.id, parsed.fields);
  if (!featureCheck.allowed) return { error: featureCheck.error, code: featureCheck.code };

  const { error } = await supabase
    .from("dm_flows")
    .update({
      // instagram_account_id is deliberately absent: a flow's sessions and
      // leads belong to its account, so it's fixed once created.
      name: parsed.fields.name,
      keyword_match: parsed.fields.keyword_match,
      keywords: parsed.fields.keywords,
      excluded_keywords: parsed.fields.excluded_keywords,
      trigger_keyword: parsed.fields.trigger_keyword,
      instagram_media_id: parsed.fields.instagram_media_id,
      send_public_reply: parsed.fields.send_public_reply,
      public_reply_messages: parsed.fields.public_reply_messages,
      public_reply_message: parsed.fields.public_reply_message,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    return { error: error.message };
  }

  // Whole-flow step replace: simplest way to keep step_order contiguous
  // after add/remove/reorder in the builder. Any session mid-flow when
  // this happens may land on a step_order that changed meaning — an
  // accepted MVP tradeoff (see migration notes).
  const stepsError = await replaceSteps(supabase, id, parsed.fields.steps);
  if (stepsError) {
    return { error: stepsError.message };
  }

  revalidatePath("/dashboard/flows");
  return { ok: true };
}

/** Used by the edit modal — reports success back instead of navigating away. */
export async function updateFlow(
  id: string,
  _prevState: FlowFormState,
  formData: FormData
): Promise<FlowFormState> {
  return updateFlowCore(id, formData);
}

export async function deleteFlow(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("dm_flows").delete().eq("id", id);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/flows");
  return actionOk();
}

export async function deleteFlows(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return actionOk();

  const supabase = await createClient();
  const { error } = await supabase.from("dm_flows").delete().in("id", ids);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/flows");
  return actionOk();
}

export interface FlowFormData {
  accounts: { id: string; handle: string; label: string }[];
  linkInBio: LinkInBioOptions;
  initialValues?: FlowWizardInitialValues;
}

/** Fetches everything the flow-form modal needs to render — the account list
 *  always, and the flow's own data when editing — in one round trip from the
 *  client, since the modal isn't backed by a server-rendered page. */
export async function getFlowFormData(
  id?: string
): Promise<FlowFormData | { error: string; code?: "PLAN_LIMIT_REACHED" }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "flows", {
    featureOnly: Boolean(id),
  });
  if (!limitCheck.allowed) return { error: limitCheck.error, code: limitCheck.code };

  const accountsPromise = supabase
    .from("instagram_accounts")
    .select("id, username, instagram_user_id")
    .order("created_at", { ascending: false });
  const linkInBioPromise = getLinkInBioOptions();

  if (!id) {
    const [{ data }, linkInBio] = await Promise.all([accountsPromise, linkInBioPromise]);
    return { accounts: mapFlowFormAccounts(data), linkInBio };
  }

  const [{ data: accountsData }, linkInBio, { data: flow }, { data: steps }] = await Promise.all([
    accountsPromise,
    linkInBioPromise,
    supabase
      .from("dm_flows")
      .select(
        "id, instagram_account_id, name, keyword_match, keywords, excluded_keywords, trigger_keyword, instagram_media_id, send_public_reply, public_reply_messages, public_reply_message"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("dm_flow_steps")
      .select(
        "step_order, message_text, expects_reply, collects_email, intent_map, options, attachment_url, attachment_type, followup_enabled, followup_delay_hours, followup_message, buttons, button_card_title"
      )
      .eq("flow_id", id)
      .order("step_order", { ascending: true }),
  ]);

  if (!flow) {
    return { error: "Flow not found." };
  }

  return {
    accounts: mapFlowFormAccounts(accountsData),
    linkInBio,
    initialValues: {
      instagram_account_id: flow.instagram_account_id,
      name: flow.name,
      keyword_match: flow.keyword_match,
      // Flows created before keyword sets existed only have the singular column.
      keywords: flow.keywords?.length
        ? flow.keywords
        : flow.trigger_keyword
          ? [flow.trigger_keyword]
          : [],
      excluded_keywords: flow.excluded_keywords ?? [],
      trigger_keyword: flow.trigger_keyword,
      instagram_media_id: flow.instagram_media_id,
      send_public_reply: flow.send_public_reply,
      public_reply_messages: flow.public_reply_messages?.length
        ? flow.public_reply_messages
        : flow.public_reply_message
          ? [flow.public_reply_message]
          : [],
      public_reply_message: flow.public_reply_message,
      steps: (steps ?? []).map((step) => ({
        step_order: step.step_order,
        message_text: step.message_text,
        expects_reply: step.expects_reply,
        collects_email: step.collects_email,
        intent_map: step.intent_map ?? {},
        options: step.options ?? [],
        attachment_url: step.attachment_url,
        attachment_type: step.attachment_type,
        followup_enabled: step.followup_enabled,
        followup_delay_hours: step.followup_delay_hours,
        followup_message: step.followup_message,
        buttons: step.buttons ?? [],
        button_card_title: step.button_card_title,
      })),
    },
  };
}

function mapFlowFormAccounts(
  data: { id: string; username: string | null; instagram_user_id: string }[] | null
) {
  return (data ?? []).map((account) => {
    const handle = (account.username ?? account.instagram_user_id) as string;
    return { id: account.id as string, handle, label: `@${handle}` };
  });
}

export async function toggleFlowActive(id: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return actionErr("Not signed in.");
  }
  const limitCheck = await checkPlanLimit(user.id, "flows", { featureOnly: true });
  if (!limitCheck.allowed) {
    return actionErr(limitCheck.error);
  }

  const { error } = await supabase
    .from("dm_flows")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return actionErr(error.message);
  }

  revalidatePath("/dashboard/flows");
  return actionOk();
}
