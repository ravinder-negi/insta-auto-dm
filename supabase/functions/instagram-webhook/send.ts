import { describeGraphError, isInvalidTokenError } from "../_shared/instagramToken.ts";
import {
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  buttonLinksText,
  cardCopy,
  collapseToSingleMessage,
} from "./compose.ts";
import {
  INSTAGRAM_API_VERSION,
  INSTAGRAM_GRAPH_BASE_URL,
  supabaseAdmin,
} from "./config.ts";
import type { AttachmentType, RuleButton } from "./types.ts";

/** Checks whether a commenter follows the business account. Fails closed on error. */
export async function checkUserFollowsBusiness(
  instagramScopedId: string,
  accessToken: string
): Promise<boolean> {
  const url = `${INSTAGRAM_GRAPH_BASE_URL}/${INSTAGRAM_API_VERSION}/${instagramScopedId}?fields=is_user_follow_business`;

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await response.json();

    if (!response.ok) {
      console.error("Follow-check API error:", JSON.stringify(data));
      await flagInvalidToken(accessToken, data, response.status);
      return false;
    }

    return data.is_user_follow_business === true;
  } catch (error) {
    console.error("Follow-check network error:", String(error));
    return false;
  }
}

/** Records Meta's `x-app-usage` rate-limit header (best-effort). */
export async function recordApiUsage(header: string | null) {
  if (!header) return;

  let usage: { call_count?: number; total_cputime?: number; total_time?: number };
  try {
    usage = JSON.parse(header);
  } catch {
    console.error("Unparseable x-app-usage header:", header);
    return;
  }

  const { error } = await supabaseAdmin
    .from("api_usage")
    .update({
      call_count: usage.call_count ?? null,
      total_cputime: usage.total_cputime ?? null,
      total_time: usage.total_time ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) {
    console.error("Failed to record api_usage:", error.message);
  }
}

/** Flags an Instagram access token as expired when Graph API returns code 190. */
export async function flagInvalidToken(
  accessToken: string,
  responseBody: unknown,
  httpStatus: number
) {
  if (!isInvalidTokenError(responseBody)) return;

  const { error } = await supabaseAdmin
    .from("instagram_accounts")
    .update({
      token_status: "expired",
      token_error: describeGraphError(responseBody, httpStatus),
    })
    .eq("access_token", accessToken);

  if (error) {
    console.error("Failed to flag expired Instagram token:", error.message);
  }
}

export async function sendInstagramMessage({
  instagramUserId,
  accessToken,
  recipient,
  message,
}: {
  instagramUserId: string;
  accessToken: string;
  recipient: { comment_id: string } | { id: string };
  message: string;
}) {
  return await sendMessagePayload({
    instagramUserId,
    accessToken,
    recipient,
    message: { text: message },
  });
}

export async function sendInstagramButtonTemplate({
  instagramUserId,
  accessToken,
  recipient,
  title,
  subtitle,
  imageUrl,
  defaultActionUrl,
  buttons,
}: {
  instagramUserId: string;
  accessToken: string;
  recipient: { comment_id: string } | { id: string };
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  defaultActionUrl?: string | null;
  buttons: RuleButton[];
}) {
  return await sendMessagePayload({
    instagramUserId,
    accessToken,
    recipient,
    message: {
      attachment: {
        type: "template",
        payload: {
          template_type: "generic",
          elements: [
            {
              title: title.slice(0, CARD_TITLE_MAX_LENGTH),
              ...(subtitle
                ? { subtitle: subtitle.slice(0, CARD_SUBTITLE_MAX_LENGTH) }
                : {}),
              ...(imageUrl ? { image_url: imageUrl } : {}),
              ...(defaultActionUrl
                ? {
                    default_action: {
                      type: "web_url",
                      url: defaultActionUrl,
                    },
                  }
                : {}),
              buttons: buttons.slice(0, 3).map((button) => ({
                type: "web_url",
                url: button.url,
                title: button.label,
              })),
            },
          ],
        },
      },
    },
  });
}

/** Shared POST to /{ig-user-id}/messages — text, attachment, or template. */
export async function sendMessagePayload({
  instagramUserId,
  accessToken,
  recipient,
  message,
}: {
  instagramUserId: string;
  accessToken: string;
  recipient: { comment_id: string } | { id: string };
  message: Record<string, unknown>;
}): Promise<{ success: true; messageId?: string } | { success: false; error: string }> {
  const url = `${INSTAGRAM_GRAPH_BASE_URL}/${INSTAGRAM_API_VERSION}/${instagramUserId}/messages`;

  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ recipient, message }),
    });
  } catch (networkError) {
    return {
      success: false,
      error: `Network error calling Instagram API: ${String(networkError)}`,
    };
  }

  await recordApiUsage(response.headers.get("x-app-usage"));

  let responseBody: Record<string, unknown> = {};

  try {
    responseBody = await response.json();
  } catch {
    // non-JSON body; fall through with an empty object
  }

  if (!response.ok) {
    await flagInvalidToken(accessToken, responseBody, response.status);
    return {
      success: false,
      error: `Instagram API ${response.status}: ${JSON.stringify(responseBody)}`,
    };
  }

  const messageId =
    typeof responseBody.message_id === "string"
      ? responseBody.message_id
      : undefined;

  return { success: true, messageId };
}

export async function sendInstagramAttachment({
  instagramUserId,
  accessToken,
  recipient,
  attachmentUrl,
  attachmentType,
}: {
  instagramUserId: string;
  accessToken: string;
  recipient: { comment_id: string } | { id: string };
  attachmentUrl: string;
  attachmentType: AttachmentType;
}): Promise<{ success: true; messageId?: string } | { success: false; error: string }> {
  return await sendMessagePayload({
    instagramUserId,
    accessToken,
    recipient,
    message: {
      attachment: {
        type: attachmentType,
        payload: { url: attachmentUrl, is_reusable: true },
      },
    },
  });
}

export async function checkMonthlyDmQuota(
  instagramAccountId: string,
  needed = 1
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  if (Deno.env.get("BILLING_ENABLED") !== "true") {
    return { allowed: true };
  }
  try {
    const { data, error } = await supabaseAdmin.rpc("check_monthly_dm_quota", {
      p_instagram_account_id: instagramAccountId,
      p_needed: needed,
    });
    if (error || !Array.isArray(data) || data.length === 0) {
      return { allowed: true };
    }
    const row = data[0] as {
      allowed: boolean;
      used_count: number;
      max_limit: number | null;
      plan_name: string;
    };
    if (!row.allowed) {
      return {
        allowed: false,
        error: `Monthly DM limit reached (${row.used_count}/${row.max_limit ?? "unlimited"} on ${row.plan_name} plan).`,
      };
    }
    return { allowed: true };
  } catch (err) {
    console.error("Monthly DM quota check failed:", err);
    return { allowed: true };
  }
}

export async function sendRuleOrStepMessage(input: {
  instagramAccountId?: string;
  instagramUserId: string;
  accessToken: string;
  recipient: { comment_id: string } | { id: string };
  recipientIgId?: string;
  text: string;
  buttons?: RuleButton[];
  cardTitle?: string | null;
  cardSubtitle?: string | null;
  defaultActionUrl?: string | null;
  attachmentUrl: string | null;
  attachmentType: AttachmentType | null;
  singleMessage?: boolean;
}): Promise<{ success: true; messageId?: string } | { success: false; error: string }> {
  if (input.instagramAccountId) {
    const quota = await checkMonthlyDmQuota(input.instagramAccountId);
    if (!quota.allowed) {
      return { success: false, error: quota.error };
    }
  }

  const {
    instagramUserId,
    accessToken,
    recipient,
    recipientIgId,
    text,
    buttons = [],
    cardTitle,
    cardSubtitle,
    defaultActionUrl,
    attachmentUrl,
    attachmentType,
  } = input.singleMessage
    ? collapseToSingleMessage({ ...input, buttons: input.buttons ?? [] })
    : input;

  const copy = buttons.length ? cardCopy(text, cardTitle ?? null, cardSubtitle) : null;

  let lastResult: { success: true; messageId?: string } | { success: false; error: string } = {
    success: true,
  };

  let activeRecipient: { comment_id: string } | { id: string } = recipient;
  function spendRecipient() {
    if (recipientIgId) activeRecipient = { id: recipientIgId };
  }

  if (text.trim() && (!copy || copy.sendTextSeparately)) {
    lastResult = await sendInstagramMessage({
      instagramUserId,
      accessToken,
      recipient: activeRecipient,
      message: text,
    });

    if (!lastResult.success) return lastResult;
    spendRecipient();
  }

  let imageSentOnCard = false;

  if (copy) {
    const cardImage =
      attachmentUrl && (attachmentType ?? "image") === "image" ? attachmentUrl : null;

    const cardResult = await sendInstagramButtonTemplate({
      instagramUserId,
      accessToken,
      recipient: activeRecipient,
      title: copy.title,
      subtitle: copy.subtitle,
      imageUrl: cardImage,
      defaultActionUrl,
      buttons,
    });

    if (cardResult.success) {
      lastResult = cardResult;
      imageSentOnCard = Boolean(cardImage);
      spendRecipient();
    } else {
      console.error("Generic template rejected, falling back to text:", cardResult.error);

      const linksResult = await sendInstagramMessage({
        instagramUserId,
        accessToken,
        recipient: activeRecipient,
        message: copy.sendTextSeparately
          ? buttonLinksText(buttons)
          : `${text}\n\n${buttonLinksText(buttons)}`,
      });

      if (!linksResult.success) return linksResult;
      lastResult = linksResult;
      spendRecipient();
    }
  }

  if (!attachmentUrl || imageSentOnCard) {
    return lastResult;
  }

  return await sendInstagramAttachment({
    instagramUserId,
    accessToken,
    recipient: activeRecipient,
    attachmentUrl,
    attachmentType: attachmentType ?? "image",
  });
}

export async function postPublicCommentReply({
  commentId,
  accessToken,
  message,
}: {
  commentId: string;
  accessToken: string;
  message: string;
}): Promise<{ success: true } | { success: false; error: string }> {
  const url = `${INSTAGRAM_GRAPH_BASE_URL}/${INSTAGRAM_API_VERSION}/${commentId}/replies`;

  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message }),
    });
  } catch (networkError) {
    return {
      success: false,
      error: `Network error calling Instagram API: ${String(networkError)}`,
    };
  }

  await recordApiUsage(response.headers.get("x-app-usage"));

  if (!response.ok) {
    let responseBody: Record<string, unknown> = {};

    try {
      responseBody = await response.json();
    } catch {
      // non-JSON body; fall through with an empty object
    }

    await flagInvalidToken(accessToken, responseBody, response.status);

    return {
      success: false,
      error: `Instagram API ${response.status}: ${JSON.stringify(responseBody)}`,
    };
  }

  return { success: true };
}
