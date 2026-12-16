import {
  LIVE_SEND_MAX_DELAY_SECONDS,
  pickPublicReply,
  scheduledMessagePayloads,
  withCommenterMention,
  withOptionsList,
} from "../compose.ts";
import { logDbError, sleep, supabaseAdmin } from "../config.ts";
import { resolveInstagramAccount, scheduleFollowups } from "./followups.ts";
import {
  postPublicCommentReply,
  sendInstagramMessage,
  sendRuleOrStepMessage,
} from "../send.ts";
import {
  handleDmKeywordEvent,
  handlePostShareEvent,
  handleStoryReplyEvent,
} from "../triggers/inboundDm.ts";
import type {
  AutomationRule,
  DmFlow,
  DmFlowSession,
  DmFlowStep,
  InstagramWebhookPayload,
} from "../types.ts";
import {
  EMAIL_PATTERN,
  EMAIL_RETRY_MESSAGE,
  extractSharedMediaId,
  hasAllowedTld,
  matchIntent,
  matchOption,
  optionRetryMessage,
} from "./parse.ts";

export async function handlePendingEmailPrompt({
  instagramAccount,
  senderId,
  text,
}: {
  instagramAccount: { id: string; instagram_user_id: string; access_token: string };
  senderId: string;
  text: string;
}): Promise<boolean> {
  const { data: prompt } = await supabaseAdmin
    .from("automation_email_prompts")
    .select("id, automation_rule_id")
    .eq("instagram_account_id", instagramAccount.id)
    .eq("ig_sender_id", senderId)
    .eq("status", "pending")
    .order("prompted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!prompt) return false;

  const email = text.trim();

  if (!EMAIL_PATTERN.test(email) || !hasAllowedTld(email)) {
    const retryResult = await sendInstagramMessage({
      instagramUserId: instagramAccount.instagram_user_id,
      accessToken: instagramAccount.access_token,
      recipient: { id: senderId },
      message: EMAIL_RETRY_MESSAGE,
    });

    if (!retryResult.success) {
      console.error("Email retry prompt send failed:", retryResult.error);
    }

    return true;
  }

  const ruleId = prompt.automation_rule_id as string;

  const { error: leadError } = await supabaseAdmin
    .from("automation_rule_leads")
    .upsert(
      {
        automation_rule_id: ruleId,
        instagram_account_id: instagramAccount.id,
        ig_sender_id: senderId,
        email,
      },
      { onConflict: "automation_rule_id,ig_sender_id" }
    );

  if (leadError) {
    console.error("Failed to store rule lead:", leadError.message);
  }

  await supabaseAdmin
    .from("automation_email_prompts")
    .update({ status: "collected", collected_at: new Date().toISOString() })
    .eq("id", prompt.id);

  const { data: rule } = await supabaseAdmin
    .from("automation_rules")
    .select(
      "id, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, attachment_url, attachment_type"
    )
    .eq("id", ruleId)
    .maybeSingle();

  if (!rule) return true;

  const typedRule = rule as Pick<
    AutomationRule,
    | "id"
    | "send_delay_seconds"
    | "dm_message"
    | "dm_buttons"
    | "dm_button_card_title"
    | "dm_card_subtitle"
    | "dm_default_action_url"
    | "attachment_url"
    | "attachment_type"
  >;
  const buttons = typedRule.dm_buttons ?? [];
  const delaySeconds = typedRule.send_delay_seconds ?? 0;

  if (delaySeconds > LIVE_SEND_MAX_DELAY_SECONDS) {
    const sendAt = Date.now() + delaySeconds * 1000;

    const { error: scheduleError } = await supabaseAdmin.from("scheduled_dms").insert(
      scheduledMessagePayloads({
        text: typedRule.dm_message,
        buttons,
        cardTitle: typedRule.dm_button_card_title,
        cardSubtitle: typedRule.dm_card_subtitle,
        defaultActionUrl: typedRule.dm_default_action_url,
        attachmentUrl: typedRule.attachment_url,
        attachmentType: typedRule.attachment_type,
      }).map((payload, index) => ({
        instagram_account_id: instagramAccount.id,
        automation_rule_id: typedRule.id,
        recipient_ig_id: senderId,
        message: typeof payload.text === "string" ? payload.text : "",
        message_payload: payload,
        send_after: new Date(sendAt + index * 1000).toISOString(),
      }))
    );
    logDbError("post-email scheduled_dms insert", scheduleError);

    const { error: execError } = await supabaseAdmin
      .from("automation_executions")
      .insert({
        automation_rule_id: typedRule.id,
        instagram_account_id: instagramAccount.id,
        commenter_instagram_id: senderId,
        status: scheduleError ? "failed" : "scheduled",
        dm_message: typedRule.dm_message,
        error_message: scheduleError?.message ?? null,
      });
    logDbError("post-email automation_executions insert", execError);
  } else {
    if (delaySeconds > 0) {
      await sleep(delaySeconds * 1000);
    }

    const result = await sendRuleOrStepMessage({
      instagramAccountId: instagramAccount.id,
      instagramUserId: instagramAccount.instagram_user_id,
      accessToken: instagramAccount.access_token,
      recipient: { id: senderId },
      text: typedRule.dm_message,
      buttons,
      cardTitle: typedRule.dm_button_card_title,
      cardSubtitle: typedRule.dm_card_subtitle,
      defaultActionUrl: typedRule.dm_default_action_url,
      attachmentUrl: typedRule.attachment_url,
      attachmentType: typedRule.attachment_type,
    });

    if (!result.success) {
      console.error("Primary DM after email capture failed:", result.error);
    }

    const { error: execError } = await supabaseAdmin
      .from("automation_executions")
      .insert({
        automation_rule_id: typedRule.id,
        instagram_account_id: instagramAccount.id,
        commenter_instagram_id: senderId,
        status: result.success ? "sent" : "failed",
        dm_message: typedRule.dm_message,
        instagram_message_id: result.success ? (result.messageId ?? null) : null,
        error_message: result.success ? null : result.error,
      });
    logDbError("post-email automation_executions insert", execError);
  }

  await scheduleFollowups({
    ruleId: typedRule.id,
    instagramAccountId: instagramAccount.id,
    recipientIgId: senderId,
    baseDelaySeconds: delaySeconds,
  });

  return true;
}

export async function startDmFlow({
  flow,
  instagramAccount,
  commentId,
  senderId,
  commenterUsername,
}: {
  flow: DmFlow;
  instagramAccount: { id: string; instagram_user_id: string; access_token: string };
  commentId: string;
  senderId: string;
  commenterUsername?: string;
}) {
  const { data: firstStep, error: stepError } = await supabaseAdmin
    .from("dm_flow_steps")
    .select(
      "id, flow_id, step_order, message_text, expects_reply, intent_map, collects_email, options, attachment_url, attachment_type, buttons, button_card_title"
    )
    .eq("flow_id", flow.id)
    .eq("step_order", 1)
    .maybeSingle();

  if (stepError || !firstStep) {
    console.error("DM flow has no step 1, skipping:", flow.id, stepError?.message);
    return;
  }

  const { error: sessionInsertError } = await supabaseAdmin
    .from("dm_flow_sessions")
    .insert({
      flow_id: flow.id,
      instagram_account_id: instagramAccount.id,
      ig_sender_id: senderId,
      current_step_order: 1,
      status: firstStep.expects_reply ? "active" : "completed",
      trigger_comment_id: commentId,
    });

  if (sessionInsertError) {
    if (sessionInsertError.code === "23505") {
      console.log("DM flow already started for this comment:", commentId);
      return;
    }
    console.error("Failed to create dm_flow_sessions row:", sessionInsertError.message);
    return;
  }

  const publicReply = pickPublicReply(flow);

  if (flow.send_public_reply && publicReply) {
    const publicReplyResult = await postPublicCommentReply({
      commentId,
      accessToken: instagramAccount.access_token,
      message: withCommenterMention(publicReply, commenterUsername),
    });

    if (!publicReplyResult.success) {
      console.error("Public comment reply failed:", flow.id, publicReplyResult.error);
    }
  }

  const result = await sendRuleOrStepMessage({
    instagramAccountId: instagramAccount.id,
    instagramUserId: instagramAccount.instagram_user_id,
    accessToken: instagramAccount.access_token,
    recipient: { comment_id: commentId },
    recipientIgId: senderId,
    singleMessage: true,
    text: withOptionsList(
      (firstStep as DmFlowStep).message_text,
      (firstStep as DmFlowStep).options ?? []
    ),
    buttons: (firstStep as DmFlowStep).buttons ?? [],
    cardTitle: (firstStep as DmFlowStep).button_card_title,
    attachmentUrl: (firstStep as DmFlowStep).attachment_url,
    attachmentType: (firstStep as DmFlowStep).attachment_type,
  });

  if (!result.success) {
    console.error("DM flow step 1 send failed:", flow.id, result.error);
  }
}

export async function handleMessagingEvent(
  instagramAccountId: string | undefined,
  event: NonNullable<
    NonNullable<InstagramWebhookPayload["entry"]>[number]["messaging"]
  >[number]
) {
  if (event.message?.is_echo) return;

  const senderId = event.sender?.id;
  const text = event.message?.text?.trim();
  const mid = event.message?.mid;
  const storyId = event.message?.reply_to?.story?.id;
  const shareAttachment = event.message?.attachments?.find(
    (attachment) =>
      attachment.type === "share" ||
      attachment.type === "ig_post" ||
      attachment.type === "ig_reel"
  );

  if (!senderId) return;

  const instagramAccount = await resolveInstagramAccount(instagramAccountId);
  if (!instagramAccount || !instagramAccount.is_active) return;

  if (event.message) {
    await recordInboundMessage(instagramAccount.id, senderId, event.timestamp);
  }

  if (!text && !shareAttachment) return;

  if (storyId && mid && text) {
    await handleStoryReplyEvent({
      instagramAccount,
      senderId,
      storyId,
      mid,
      text,
    });
    return;
  }

  if (shareAttachment && mid) {
    await handlePostShareEvent({
      instagramAccount,
      senderId,
      mid,
      sharedUrl: shareAttachment.payload?.url ?? null,
      sharedMediaId: extractSharedMediaId(shareAttachment.payload),
    });
    return;
  }

  if (!text) return;

  if (mid && !(await claimInboundMessage(mid, instagramAccount.id))) {
    console.log("Inbound message already processed:", mid);
    return;
  }

  const emailHandled = await handlePendingEmailPrompt({
    instagramAccount,
    senderId,
    text,
  });
  if (emailHandled) return;

  const { data: session, error: sessionError } = await supabaseAdmin
    .from("dm_flow_sessions")
    .select("id, flow_id, current_step_order")
    .eq("instagram_account_id", instagramAccount.id)
    .eq("ig_sender_id", senderId)
    .eq("status", "active")
    .order("last_interaction_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (sessionError) {
    console.error("Failed to look up dm_flow_sessions:", sessionError.message);
    return;
  }

  if (!session) {
    if (mid) {
      await handleDmKeywordEvent({ instagramAccount, senderId, mid, text });
    }
    return;
  }

  const typedSession = session as DmFlowSession;

  const { data: currentStep } = await supabaseAdmin
    .from("dm_flow_steps")
    .select("id, flow_id, step_order, message_text, expects_reply, intent_map, collects_email, options")
    .eq("flow_id", typedSession.flow_id)
    .eq("step_order", typedSession.current_step_order)
    .maybeSingle();

  if (!currentStep || !(currentStep as DmFlowStep).expects_reply) {
    await supabaseAdmin
      .from("dm_flow_sessions")
      .update({ status: "completed", last_interaction_at: new Date().toISOString() })
      .eq("id", typedSession.id);
    return;
  }

  const step = currentStep as DmFlowStep;
  const intentMap = step.intent_map ?? {};
  const options = step.options ?? [];

  let targetStepOrder: number | undefined;

  if (options.length > 0) {
    const matched = matchOption(text, options);

    if (!matched) {
      const retryResult = await sendInstagramMessage({
        instagramUserId: instagramAccount.instagram_user_id,
        accessToken: instagramAccount.access_token,
        recipient: { id: senderId },
        message: optionRetryMessage(options),
      });

      if (!retryResult.success) {
        console.error(
          "Option retry prompt send failed:",
          typedSession.flow_id,
          retryResult.error
        );
      }

      await supabaseAdmin
        .from("dm_flow_sessions")
        .update({ last_interaction_at: new Date().toISOString() })
        .eq("id", typedSession.id);
      return;
    }

    targetStepOrder = matched.target_step_order ?? undefined;
  } else if (step.collects_email) {
    const email = text.trim();

    if (!EMAIL_PATTERN.test(email) || !hasAllowedTld(email)) {
      const retryResult = await sendInstagramMessage({
        instagramUserId: instagramAccount.instagram_user_id,
        accessToken: instagramAccount.access_token,
        recipient: { id: senderId },
        message: EMAIL_RETRY_MESSAGE,
      });

      if (!retryResult.success) {
        console.error(
          "Email retry prompt send failed:",
          typedSession.flow_id,
          retryResult.error
        );
      }

      await supabaseAdmin
        .from("dm_flow_sessions")
        .update({ last_interaction_at: new Date().toISOString() })
        .eq("id", typedSession.id);
      return;
    }

    const { error: leadError } = await supabaseAdmin.from("dm_flow_leads").upsert(
      {
        flow_id: typedSession.flow_id,
        instagram_account_id: instagramAccount.id,
        ig_sender_id: senderId,
        email,
      },
      { onConflict: "flow_id,ig_sender_id" }
    );

    if (leadError) {
      console.error("Failed to store dm_flow_leads row:", leadError.message);
    }

    targetStepOrder = intentMap.yes ?? intentMap.default;
  } else {
    const intent = matchIntent(text);
    targetStepOrder = intentMap[intent] ?? intentMap.default;
  }

  if (targetStepOrder == null) {
    await supabaseAdmin
      .from("dm_flow_sessions")
      .update({ status: "completed", last_interaction_at: new Date().toISOString() })
      .eq("id", typedSession.id);
    return;
  }

  const { data: nextStep } = await supabaseAdmin
    .from("dm_flow_steps")
    .select(
      "id, flow_id, step_order, message_text, expects_reply, intent_map, collects_email, options, attachment_url, attachment_type, buttons, button_card_title"
    )
    .eq("flow_id", typedSession.flow_id)
    .eq("step_order", targetStepOrder)
    .maybeSingle();

  if (!nextStep) {
    await supabaseAdmin
      .from("dm_flow_sessions")
      .update({ status: "completed", last_interaction_at: new Date().toISOString() })
      .eq("id", typedSession.id);
    return;
  }

  const { data: advanced, error: advanceError } = await supabaseAdmin
    .from("dm_flow_sessions")
    .update({
      current_step_order: targetStepOrder,
      status: (nextStep as DmFlowStep).expects_reply ? "active" : "completed",
      last_interaction_at: new Date().toISOString(),
    })
    .eq("id", typedSession.id)
    .eq("status", "active")
    .eq("current_step_order", typedSession.current_step_order)
    .select("id");

  if (advanceError) {
    console.error("Failed to advance dm_flow_sessions row:", advanceError.message);
    return;
  }

  if (!advanced || advanced.length === 0) {
    console.log("DM flow session already advanced, skipping:", typedSession.id);
    return;
  }

  const result = await sendRuleOrStepMessage({
    instagramAccountId: instagramAccount.id,
    instagramUserId: instagramAccount.instagram_user_id,
    accessToken: instagramAccount.access_token,
    recipient: { id: senderId },
    text: withOptionsList(
      (nextStep as DmFlowStep).message_text,
      (nextStep as DmFlowStep).options ?? []
    ),
    buttons: (nextStep as DmFlowStep).buttons ?? [],
    cardTitle: (nextStep as DmFlowStep).button_card_title,
    attachmentUrl: (nextStep as DmFlowStep).attachment_url,
    attachmentType: (nextStep as DmFlowStep).attachment_type,
  });

  if (!result.success) {
    console.error("DM flow step send failed:", typedSession.flow_id, result.error);
  }
}

export async function recordInboundMessage(
  instagramAccountId: string,
  senderId: string,
  timestampMs: number | undefined
) {
  const at =
    typeof timestampMs === "number" && Number.isFinite(timestampMs)
      ? new Date(Math.min(timestampMs, Date.now()))
      : new Date();

  const { error } = await supabaseAdmin.rpc("record_instagram_inbound_message", {
    p_instagram_account_id: instagramAccountId,
    p_ig_user_id: senderId,
    p_at: at.toISOString(),
  });

  if (error) {
    console.error("Failed to record inbound message window:", error.message);
  }
}

export async function claimInboundMessage(mid: string, instagramAccountId: string): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from("processed_inbound_messages")
    .insert({ mid, instagram_account_id: instagramAccountId });

  if (!error) return true;
  if (error.code === "23505") return false;

  console.error("Failed to record processed inbound message:", error.message);
  return true;
}
