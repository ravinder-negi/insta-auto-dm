import { commentMatchesRule } from "../../_shared/keywordMatch.ts";
import {
  LIVE_SEND_MAX_DELAY_SECONDS,
  pickPublicReply,
  scheduledMessagePayloads,
  withCommenterMention,
} from "../compose.ts";
import {
  INSTAGRAM_WEB_BASE_URL,
  logDbError,
  sleep,
  supabaseAdmin,
} from "../config.ts";
import { startDmFlow } from "../flows/engine.ts";
import { resolveInstagramAccount, scheduleFollowups } from "../flows/followups.ts";
import {
  checkMonthlyDmQuota,
  checkUserFollowsBusiness,
  postPublicCommentReply,
  sendRuleOrStepMessage,
} from "../send.ts";
import type {
  AutomationRule,
  CommentValue,
  DmFlow,
  InstagramWebhookPayload,
} from "../types.ts";

export async function handleCommentChange(
  instagramAccountId: string | undefined,
  comment: CommentValue | undefined,
  fullPayload: InstagramWebhookPayload,
  triggerType: "comment_keyword" | "live_comment" = "comment_keyword"
) {
  const commentId = comment?.id;
  const commentText = comment?.text?.trim() ?? "";
  const commenterId = comment?.from?.id;
  const commenterUsername = comment?.from?.username;
  const mediaId = comment?.media?.id;
  const parentCommentId = comment?.parent_id ?? null;

  const instagramAccount = await resolveInstagramAccount(instagramAccountId);

  if (!instagramAccount) {
    console.log("Instagram account not found:", instagramAccountId);
    return;
  }

  const { error: webhookError } = await supabaseAdmin
    .from("webhook_events")
    .insert({
      event_type: triggerType === "live_comment" ? "live_comments" : "comments",
      instagram_account_id: instagramAccount.id,
      payload: fullPayload,
    });

  if (webhookError) {
    console.error("Failed to store webhook event:", webhookError.message);
  }

  if (!commentId || !commenterId || !mediaId || !commentText) {
    console.log("Skipping incomplete comment payload");
    return;
  }

  if (parentCommentId) {
    console.log("Skipping nested comment/reply:", commentId);
    return;
  }

  if (!instagramAccount.is_active) {
    console.log("Instagram account inactive:", instagramAccountId);
    return;
  }

  if (commenterId === instagramAccount.instagram_user_id) {
    console.log("Skipping the account's own comment:", commentId);
    return;
  }

  const { data: existingExecution } = await supabaseAdmin
    .from("automation_executions")
    .select("id")
    .eq("instagram_comment_id", commentId)
    .maybeSingle();

  if (existingExecution) {
    console.log("Comment already processed:", commentId);
    return;
  }

  const { data: flows, error: flowsError } = await supabaseAdmin
    .from("dm_flows")
    .select(
      "id, keyword_match, keywords, excluded_keywords, trigger_keyword, instagram_media_id, send_public_reply, public_reply_messages, public_reply_message"
    )
    .eq("instagram_account_id", instagramAccount.id)
    .eq("is_active", true);

  if (flowsError) {
    console.error("Failed to load dm_flows:", flowsError.message);
  }

  const normalizedCommentForFlow = commentText.trim().toLowerCase();

  const matchedFlow = ((flows ?? []) as DmFlow[])
    .filter(
      (flow) => flow.instagram_media_id === mediaId || flow.instagram_media_id === null
    )
    .filter((flow) =>
      commentMatchesRule(
        {
          keyword_match: flow.keyword_match,
          keywords: flow.keywords,
          excluded_keywords: flow.excluded_keywords,
          keyword: flow.trigger_keyword,
        },
        normalizedCommentForFlow
      )
    )
    .sort(
      (a, b) =>
        (a.instagram_media_id === null ? 1 : 0) -
          (b.instagram_media_id === null ? 1 : 0) ||
        (a.keyword_match === "any" ? 1 : 0) - (b.keyword_match === "any" ? 1 : 0)
    )[0];

  if (matchedFlow) {
    console.log("DM flow matched:", matchedFlow.id);
    await startDmFlow({
      flow: matchedFlow,
      instagramAccount,
      commentId,
      senderId: commenterId,
      commenterUsername,
    });
    return;
  }

  const { data: rules, error: rulesError } = await supabaseAdmin
    .from("automation_rules")
    .select(
      "id, keyword_match, keywords, excluded_keywords, keyword, instagram_media_id, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type"
    )
    .eq("instagram_account_id", instagramAccount.id)
    .eq("trigger_type", triggerType)
    .eq("is_active", true);

  if (rulesError) {
    console.error("Failed to load automation_rules:", rulesError.message);
    return;
  }

  const normalizedComment = commentText.trim().toLowerCase();

  const matchedRule = ((rules ?? []) as AutomationRule[])
    .filter(
      (rule) =>
        rule.instagram_media_id === mediaId ||
        rule.instagram_media_id === null
    )
    .filter((rule) => commentMatchesRule(rule, normalizedComment))
    .sort(
      (a, b) =>
        (a.instagram_media_id === null ? 1 : 0) -
          (b.instagram_media_id === null ? 1 : 0) ||
        (a.keyword_match === "any" ? 1 : 0) - (b.keyword_match === "any" ? 1 : 0)
    )[0];

  if (!matchedRule) {
    console.log("No automation matched for media:", mediaId);
    return;
  }

  console.log("Automation matched:", matchedRule.id);

  const publicReply = matchedRule.send_public_reply ? pickPublicReply(matchedRule) : null;

  const postPublicReplyOnce = async () => {
    if (!publicReply) return;

    const publicReplyResult = await postPublicCommentReply({
      commentId,
      accessToken: instagramAccount.access_token,
      message: withCommenterMention(publicReply, commenterUsername),
    });

    if (!publicReplyResult.success) {
      console.error("Public comment reply failed:", commentId, publicReplyResult.error);
    }
  };

  let outgoingMessage = matchedRule.dm_message;
  let isFollowPrompt = false;

  if (matchedRule.require_follow) {
    const isFollowing = await checkUserFollowsBusiness(
      commenterId,
      instagramAccount.access_token
    );

    if (!isFollowing) {
      const { data: existingPrompt } = await supabaseAdmin
        .from("automation_follow_prompts")
        .select("id")
        .eq("automation_rule_id", matchedRule.id)
        .eq("commenter_instagram_id", commenterId)
        .maybeSingle();

      if (existingPrompt) {
        const { error: skipError } = await supabaseAdmin.from("automation_executions").insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          instagram_comment_id: commentId,
          commenter_instagram_id: commenterId,
          commenter_username: commenterUsername,
          instagram_media_id: mediaId,
          comment_text: commentText,
          status: "skipped_already_prompted",
        });
        if (skipError?.code === "23505") {
          console.log("Duplicate execution detected:", commentId);
          return;
        }
        await postPublicReplyOnce();
        console.log("Already prompted to follow, skipping:", commentId);
        return;
      }

      const profileLink = `${INSTAGRAM_WEB_BASE_URL}/_u/${
        instagramAccount.username ?? instagramAccount.instagram_user_id
      }/`;
      outgoingMessage = (matchedRule.follow_prompt_message ?? "").replaceAll(
        "{profile_link}",
        profileLink
      );
      isFollowPrompt = true;
    } else {
      await supabaseAdmin
        .from("automation_follow_prompts")
        .update({ followed_at: new Date().toISOString() })
        .eq("automation_rule_id", matchedRule.id)
        .eq("commenter_instagram_id", commenterId)
        .is("followed_at", null);
    }
  }

  let isEmailPrompt = false;

  if (matchedRule.collect_email && !isFollowPrompt) {
    const { data: lead } = await supabaseAdmin
      .from("automation_rule_leads")
      .select("id")
      .eq("automation_rule_id", matchedRule.id)
      .eq("ig_sender_id", commenterId)
      .maybeSingle();

    if (!lead) {
      const { data: existingPrompt } = await supabaseAdmin
        .from("automation_email_prompts")
        .select("id")
        .eq("automation_rule_id", matchedRule.id)
        .eq("ig_sender_id", commenterId)
        .maybeSingle();

      if (existingPrompt) {
        const { error: skipError } = await supabaseAdmin.from("automation_executions").insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          instagram_comment_id: commentId,
          commenter_instagram_id: commenterId,
          commenter_username: commenterUsername,
          instagram_media_id: mediaId,
          comment_text: commentText,
          status: "skipped_already_prompted",
        });
        if (skipError?.code === "23505") {
          console.log("Duplicate execution detected:", commentId);
          return;
        }
        await postPublicReplyOnce();
        console.log("Already asked for an email, skipping:", commentId);
        return;
      }

      outgoingMessage = matchedRule.email_prompt_message ?? "";
      isEmailPrompt = true;
    }
  }

  const { data: execution, error: executionInsertError } = await supabaseAdmin
    .from("automation_executions")
    .insert({
      automation_rule_id: matchedRule.id,
      instagram_account_id: instagramAccount.id,
      instagram_comment_id: commentId,
      commenter_instagram_id: commenterId,
      commenter_username: commenterUsername,
      instagram_media_id: mediaId,
      comment_text: commentText,
      status: "processing",
      dm_message: outgoingMessage,
    })
    .select("id")
    .single();

  if (executionInsertError) {
    if (executionInsertError.code === "23505") {
      console.log("Duplicate execution detected:", commentId);
      return;
    }

    console.error("Failed to create execution:", executionInsertError.message);
    return;
  }

  await postPublicReplyOnce();

  const isPrompt = isFollowPrompt || isEmailPrompt;
  const buttons = isPrompt ? [] : (matchedRule.dm_buttons ?? []);
  const delaySeconds = isPrompt ? 0 : (matchedRule.send_delay_seconds ?? 0);

  if (delaySeconds > LIVE_SEND_MAX_DELAY_SECONDS) {
    const quota = await checkMonthlyDmQuota(instagramAccount.id);
    if (!quota.allowed) {
      await supabaseAdmin
        .from("automation_executions")
        .update({
          status: "failed",
          error_message: quota.error,
          updated_at: new Date().toISOString(),
        })
        .eq("instagram_comment_id", commentId);
      console.warn("Monthly DM quota reached, skipping delayed comment DM:", commentId);
      return;
    }

    const sendAt = Date.now() + delaySeconds * 1000;

    const { error: scheduleError } = await supabaseAdmin
      .from("scheduled_dms")
      .insert(
        scheduledMessagePayloads({
          text: outgoingMessage,
          buttons,
          cardTitle: matchedRule.dm_button_card_title,
          cardSubtitle: isPrompt ? null : matchedRule.dm_card_subtitle,
          defaultActionUrl: isPrompt ? null : matchedRule.dm_default_action_url,
          attachmentUrl: isPrompt ? null : matchedRule.attachment_url,
          attachmentType: isPrompt ? null : matchedRule.attachment_type,
          singleMessage: true,
        }).map((payload, index) => ({
          instagram_account_id: instagramAccount.id,
          automation_rule_id: matchedRule.id,
          recipient_ig_id: commenterId,
          recipient_comment_id: index === 0 ? commentId : null,
          automation_execution_id: execution.id,
          message: typeof payload.text === "string" ? payload.text : "",
          message_payload: payload,
          send_after: new Date(sendAt + index * 1000).toISOString(),
        }))
      );

    await supabaseAdmin
      .from("automation_executions")
      .update({
        status: scheduleError ? "failed" : "scheduled",
        error_message: scheduleError?.message ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("instagram_comment_id", commentId);

    if (scheduleError) {
      console.error("Failed to schedule delayed DM:", commentId, scheduleError.message);
      return;
    }

    await scheduleFollowups({
      ruleId: matchedRule.id,
      instagramAccountId: instagramAccount.id,
      recipientIgId: commenterId,
      baseDelaySeconds: delaySeconds,
    });

    console.log("Private reply scheduled:", commentId);
    return;
  }

  if (delaySeconds > 0) {
    await sleep(delaySeconds * 1000);
  }

  const result = await sendRuleOrStepMessage({
    instagramAccountId: instagramAccount.id,
    instagramUserId: instagramAccount.instagram_user_id,
    accessToken: instagramAccount.access_token,
    recipient: { comment_id: commentId },
    recipientIgId: commenterId,
    singleMessage: true,
    text: outgoingMessage,
    buttons,
    cardTitle: matchedRule.dm_button_card_title,
    cardSubtitle: isPrompt ? null : matchedRule.dm_card_subtitle,
    defaultActionUrl: isPrompt ? null : matchedRule.dm_default_action_url,
    attachmentUrl: isPrompt ? null : matchedRule.attachment_url,
    attachmentType: isPrompt ? null : matchedRule.attachment_type,
  });

  if (result.success) {
    await supabaseAdmin
      .from("automation_executions")
      .update({
        status: isFollowPrompt
          ? "follow_prompt_sent"
          : isEmailPrompt
            ? "email_prompt_sent"
            : "sent",
        instagram_message_id: result.messageId ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("instagram_comment_id", commentId);

    if (isFollowPrompt) {
      const { error: followErr } = await supabaseAdmin
        .from("automation_follow_prompts")
        .insert({
          automation_rule_id: matchedRule.id,
          commenter_instagram_id: commenterId,
        });
      logDbError("comment automation_follow_prompts insert", followErr);
    }

    if (isEmailPrompt) {
      const { error: emailErr } = await supabaseAdmin
        .from("automation_email_prompts")
        .insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          ig_sender_id: commenterId,
          instagram_comment_id: commentId,
        });
      logDbError("comment automation_email_prompts insert", emailErr);
    }

    if (!isPrompt) {
      await scheduleFollowups({
        ruleId: matchedRule.id,
        instagramAccountId: instagramAccount.id,
        recipientIgId: commenterId,
        baseDelaySeconds: 0,
      });
    }

    console.log("Private reply sent:", commentId);
  } else {
    await supabaseAdmin
      .from("automation_executions")
      .update({
        status: "failed",
        error_message: result.error,
        updated_at: new Date().toISOString(),
      })
      .eq("instagram_comment_id", commentId);

    console.error("Private reply failed for comment:", commentId, result.error);
  }
}
