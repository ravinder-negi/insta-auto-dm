import { commentMatchesRule, dmMatchesRule } from "../../_shared/keywordMatch.ts";
import {
  LIVE_SEND_MAX_DELAY_SECONDS,
  scheduledMessagePayloads,
} from "../compose.ts";
import {
  INSTAGRAM_WEB_BASE_URL,
  logDbError,
  sleep,
  supabaseAdmin,
} from "../config.ts";
import { scheduleFollowups } from "../flows/followups.ts";
import { extractShortcode } from "../flows/parse.ts";
import {
  checkMonthlyDmQuota,
  checkUserFollowsBusiness,
  sendRuleOrStepMessage,
} from "../send.ts";
import type { AutomationRule } from "../types.ts";

export async function runInboundDmRule({
  instagramAccount,
  senderId,
  mid,
  matchedRule,
  mediaId,
  inboundText,
  label,
}: {
  instagramAccount: { id: string; instagram_user_id: string; username: string | null; access_token: string };
  senderId: string;
  mid: string;
  matchedRule: AutomationRule;
  mediaId: string | null;
  inboundText: string | null;
  label: string;
}) {
  let outgoingMessage = matchedRule.dm_message;
  let isFollowPrompt = false;

  if (matchedRule.require_follow) {
    const isFollowing = await checkUserFollowsBusiness(
      senderId,
      instagramAccount.access_token
    );

    if (!isFollowing) {
      const { data: existingPrompt } = await supabaseAdmin
        .from("automation_follow_prompts")
        .select("id")
        .eq("automation_rule_id", matchedRule.id)
        .eq("commenter_instagram_id", senderId)
        .maybeSingle();

      if (existingPrompt) {
        await supabaseAdmin.from("automation_executions").insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          inbound_message_id: mid,
          commenter_instagram_id: senderId,
          instagram_media_id: mediaId,
          comment_text: inboundText,
          status: "skipped_already_prompted",
        });
        console.log(`Already prompted to follow, skipping ${label}:`, mid);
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
        .eq("commenter_instagram_id", senderId)
        .is("followed_at", null);
    }
  }

  let isEmailPrompt = false;

  if (matchedRule.collect_email && !isFollowPrompt) {
    const { data: lead } = await supabaseAdmin
      .from("automation_rule_leads")
      .select("id")
      .eq("automation_rule_id", matchedRule.id)
      .eq("ig_sender_id", senderId)
      .maybeSingle();

    if (!lead) {
      const { data: existingPrompt } = await supabaseAdmin
        .from("automation_email_prompts")
        .select("id")
        .eq("automation_rule_id", matchedRule.id)
        .eq("ig_sender_id", senderId)
        .maybeSingle();

      if (existingPrompt) {
        await supabaseAdmin.from("automation_executions").insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          inbound_message_id: mid,
          commenter_instagram_id: senderId,
          instagram_media_id: mediaId,
          comment_text: inboundText,
          status: "skipped_already_prompted",
        });
        console.log(`Already asked for an email, skipping ${label}:`, mid);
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
      inbound_message_id: mid,
      commenter_instagram_id: senderId,
      instagram_media_id: mediaId,
      comment_text: inboundText,
      status: "processing",
      dm_message: outgoingMessage,
    })
    .select("id")
    .single();

  if (executionInsertError) {
    if (executionInsertError.code === "23505") {
      console.log(`Duplicate ${label} execution detected:`, mid);
      return;
    }

    console.error(`Failed to create ${label} execution:`, executionInsertError.message);
    return;
  }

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
        .eq("inbound_message_id", mid);
      console.warn(`Monthly DM quota reached, skipping delayed ${label} DM:`, mid);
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
        }).map((payload, index) => ({
          instagram_account_id: instagramAccount.id,
          automation_rule_id: matchedRule.id,
          automation_execution_id: execution.id,
          recipient_ig_id: senderId,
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
      .eq("inbound_message_id", mid);

    if (scheduleError) {
      console.error(`Failed to schedule delayed ${label} DM:`, mid, scheduleError.message);
      return;
    }

    await scheduleFollowups({
      ruleId: matchedRule.id,
      instagramAccountId: instagramAccount.id,
      recipientIgId: senderId,
      baseDelaySeconds: delaySeconds,
    });

    console.log(`${label} DM scheduled:`, mid);
    return;
  }

  if (delaySeconds > 0) {
    await sleep(delaySeconds * 1000);
  }

  const result = await sendRuleOrStepMessage({
    instagramAccountId: instagramAccount.id,
    instagramUserId: instagramAccount.instagram_user_id,
    accessToken: instagramAccount.access_token,
    recipient: { id: senderId },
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
      .eq("inbound_message_id", mid);

    if (isFollowPrompt) {
      const { error: followErr } = await supabaseAdmin
        .from("automation_follow_prompts")
        .insert({
          automation_rule_id: matchedRule.id,
          commenter_instagram_id: senderId,
        });
      logDbError(`${label} automation_follow_prompts insert`, followErr);
    }

    if (isEmailPrompt) {
      const { error: emailErr } = await supabaseAdmin
        .from("automation_email_prompts")
        .insert({
          automation_rule_id: matchedRule.id,
          instagram_account_id: instagramAccount.id,
          ig_sender_id: senderId,
        });
      logDbError(`${label} automation_email_prompts insert`, emailErr);
    }

    if (!isPrompt) {
      await scheduleFollowups({
        ruleId: matchedRule.id,
        instagramAccountId: instagramAccount.id,
        recipientIgId: senderId,
        baseDelaySeconds: 0,
      });
    }

    console.log(`${label} DM sent:`, mid);
  } else {
    await supabaseAdmin
      .from("automation_executions")
      .update({
        status: "failed",
        error_message: result.error,
        updated_at: new Date().toISOString(),
      })
      .eq("inbound_message_id", mid);

    console.error(`${label} DM failed:`, mid, result.error);
  }
}

async function dmRuleRecentlyRan(rule: AutomationRule, senderId: string) {
  let query = supabaseAdmin
    .from("automation_executions")
    .select("id")
    .eq("automation_rule_id", rule.id)
    .eq("commenter_instagram_id", senderId)
    .in("status", ["sent", "scheduled", "processing"])
    .limit(1);

  if (rule.dm_repeat_after_days) {
    query = query.gte(
      "created_at",
      new Date(Date.now() - rule.dm_repeat_after_days * 86_400_000).toISOString()
    );
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to check dm_keyword repeat guard:", error.message);
    return true;
  }

  return (data ?? []).length > 0;
}

export async function handleDmKeywordEvent({
  instagramAccount,
  senderId,
  mid,
  text,
}: {
  instagramAccount: { id: string; instagram_user_id: string; username: string | null; access_token: string };
  senderId: string;
  mid: string;
  text: string;
}) {
  const { data: existingExecution } = await supabaseAdmin
    .from("automation_executions")
    .select("id")
    .eq("inbound_message_id", mid)
    .maybeSingle();

  if (existingExecution) {
    console.log("DM keyword already processed:", mid);
    return;
  }

  const { data: rules, error: rulesError } = await supabaseAdmin
    .from("automation_rules")
    .select(
      "id, keyword_match, keywords, excluded_keywords, keyword, keyword_exact, dm_repeat_after_days, instagram_media_id, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type"
    )
    .eq("instagram_account_id", instagramAccount.id)
    .eq("trigger_type", "dm_keyword")
    .eq("is_active", true);

  if (rulesError) {
    console.error("Failed to load dm_keyword automation_rules:", rulesError.message);
    return;
  }

  const normalizedText = text.trim().toLowerCase();

  const candidates = ((rules ?? []) as AutomationRule[])
    .filter((rule) => dmMatchesRule(rule, normalizedText))
    .sort((a, b) => (a.keyword_exact ? 0 : 1) - (b.keyword_exact ? 0 : 1));

  let matchedRule: AutomationRule | undefined;
  for (const rule of candidates) {
    if (await dmRuleRecentlyRan(rule, senderId)) {
      console.log("DM keyword rule already reached this person, skipping:", rule.id);
      continue;
    }
    matchedRule = rule;
    break;
  }

  if (!matchedRule) return;

  console.log("DM keyword automation matched:", matchedRule.id);

  await runInboundDmRule({
    instagramAccount,
    senderId,
    mid,
    matchedRule,
    mediaId: null,
    inboundText: text,
    label: "dm-keyword",
  });
}

export async function handleStoryReplyEvent({
  instagramAccount,
  senderId,
  storyId,
  mid,
  text,
}: {
  instagramAccount: { id: string; instagram_user_id: string; username: string | null; access_token: string };
  senderId: string;
  storyId: string;
  mid: string;
  text: string;
}) {
  const { data: existingExecution } = await supabaseAdmin
    .from("automation_executions")
    .select("id")
    .eq("inbound_message_id", mid)
    .maybeSingle();

  if (existingExecution) {
    console.log("Story reply already processed:", mid);
    return;
  }

  const { data: rules, error: rulesError } = await supabaseAdmin
    .from("automation_rules")
    .select(
      "id, keyword_match, keywords, excluded_keywords, keyword, instagram_media_id, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type"
    )
    .eq("instagram_account_id", instagramAccount.id)
    .eq("trigger_type", "story_reply")
    .eq("is_active", true);

  if (rulesError) {
    console.error("Failed to load story_reply automation_rules:", rulesError.message);
    return;
  }

  const normalizedText = text.trim().toLowerCase();

  const matchedRule = ((rules ?? []) as AutomationRule[])
    .filter(
      (rule) =>
        rule.instagram_media_id === storyId || rule.instagram_media_id === null
    )
    .filter((rule) => commentMatchesRule(rule, normalizedText))
    .sort(
      (a, b) =>
        (a.instagram_media_id === null ? 1 : 0) -
          (b.instagram_media_id === null ? 1 : 0) ||
        (a.keyword_match === "any" ? 1 : 0) - (b.keyword_match === "any" ? 1 : 0)
    )[0];

  if (!matchedRule) {
    console.log("No story-reply automation matched for story:", storyId);
    return;
  }

  console.log("Story-reply automation matched:", matchedRule.id);

  await runInboundDmRule({
    instagramAccount,
    senderId,
    mid,
    matchedRule,
    mediaId: storyId,
    inboundText: text,
    label: "story-reply",
  });
}

export async function handlePostShareEvent({
  instagramAccount,
  senderId,
  mid,
  sharedUrl,
  sharedMediaId,
}: {
  instagramAccount: { id: string; instagram_user_id: string; username: string | null; access_token: string };
  senderId: string;
  mid: string;
  sharedUrl: string | null;
  sharedMediaId: string | null;
}) {
  const { data: existingExecution } = await supabaseAdmin
    .from("automation_executions")
    .select("id")
    .eq("inbound_message_id", mid)
    .maybeSingle();

  if (existingExecution) {
    console.log("Post/reel share already processed:", mid);
    return;
  }

  const { data: rules, error: rulesError } = await supabaseAdmin
    .from("automation_rules")
    .select(
      "id, keyword_match, keywords, excluded_keywords, keyword, instagram_media_id, instagram_media_shortcode, send_delay_seconds, dm_message, dm_buttons, dm_button_card_title, dm_card_subtitle, dm_default_action_url, require_follow, follow_prompt_message, collect_email, email_prompt_message, send_public_reply, public_reply_messages, public_reply_message, attachment_url, attachment_type"
    )
    .eq("instagram_account_id", instagramAccount.id)
    .eq("trigger_type", "post_share")
    .eq("is_active", true);

  if (rulesError) {
    console.error("Failed to load post_share automation_rules:", rulesError.message);
    return;
  }

  const sharedShortcode = extractShortcode(sharedUrl);

  const matchedRule = ((rules ?? []) as AutomationRule[])
    .filter((rule) => {
      const isScoped =
        rule.instagram_media_id !== null || rule.instagram_media_shortcode !== null;
      if (!isScoped) return true;

      return (
        (sharedMediaId !== null && rule.instagram_media_id === sharedMediaId) ||
        (sharedShortcode !== null && rule.instagram_media_shortcode === sharedShortcode)
      );
    })
    .filter((rule) => commentMatchesRule(rule, ""))
    .sort((a, b) => {
      const aScoped = a.instagram_media_id !== null || a.instagram_media_shortcode !== null;
      const bScoped = b.instagram_media_id !== null || b.instagram_media_shortcode !== null;
      return (aScoped ? 0 : 1) - (bScoped ? 0 : 1);
    })[0];

  if (!matchedRule) {
    console.log("No post-share automation matched for account:", instagramAccount.id);
    return;
  }

  console.log("Post-share automation matched:", matchedRule.id);

  await runInboundDmRule({
    instagramAccount,
    senderId,
    mid,
    matchedRule,
    mediaId: null,
    inboundText: sharedUrl,
    label: "post-share",
  });
}
