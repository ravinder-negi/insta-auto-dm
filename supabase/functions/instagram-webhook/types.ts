export interface InstagramWebhookPayload {
  object?: string;

  entry?: Array<{
    id?: string;
    time?: number;

    changes?: Array<{
      field?: string;

      value?: {
        from?: {
          id?: string;
          username?: string;
        };

        media?: {
          id?: string;
          media_product_type?: string;
        };

        id?: string;
        parent_id?: string | null;
        text?: string;
      };
    }>;

    // Instagram Messaging events (DM replies) arrive here, not in `changes`.
    messaging?: Array<{
      sender?: { id?: string };
      recipient?: { id?: string };
      timestamp?: number;

      message?: {
        mid?: string;
        text?: string;
        is_echo?: boolean;
        // Present when the inbound DM is a reply to one of the business
        // account's stories — absent on every other messaging event.
        reply_to?: {
          story?: {
            id?: string;
            url?: string;
          };
        };
        // Present when the user shared one of the business account's own
        // posts/reels into the DM thread. No `text` accompanies it. The
        // payload's real media id arrives under a type-specific key (e.g.
        // ig_post_media_id, ig_reel_media_id) rather than a fixed field name
        // — see extractSharedMediaId().
        attachments?: Array<{
          type?: string;
          payload?: { url?: string; [key: string]: unknown };
        }>;
      };
    }>;
  }>;
}

export type AttachmentType = "image" | "video" | "audio" | "file";

export interface RuleButton {
  label: string;
  url: string;
}

export interface RuleFollowup {
  step_order: number;
  delay_minutes: number;
  message: string;
}

export interface AutomationRule {
  id: string;
  keyword_match: "specific" | "any";
  keywords: string[] | null;
  excluded_keywords: string[] | null;
  keyword: string | null;
  instagram_media_id: string | null;
  // Only set on a post_share rule scoped to one post — see
  // extractShortcode() for why a share is matched by shortcode
  // rather than instagram_media_id.
  instagram_media_shortcode: string | null;
  send_delay_seconds: number | null;
  dm_message: string;
  dm_buttons: RuleButton[] | null;
  dm_button_card_title: string | null;
  dm_card_subtitle: string | null;
  dm_default_action_url: string | null;
  collect_email: boolean;
  email_prompt_message: string | null;
  require_follow: boolean;
  follow_prompt_message: string | null;
  send_public_reply: boolean;
  public_reply_messages: string[] | null;
  public_reply_message: string | null;
  attachment_url: string | null;
  attachment_type: AttachmentType | null;
  // dm_keyword only: whole-message match, and how soon the same person may
  // trigger the rule again (null = only once).
  keyword_exact?: boolean;
  dm_repeat_after_days?: number | null;
}

export interface DmFlow {
  id: string;
  keyword_match: "specific" | "any";
  keywords: string[] | null;
  excluded_keywords: string[] | null;
  /** Legacy single-keyword column, kept in sync with keywords[0]. */
  trigger_keyword: string | null;
  instagram_media_id: string | null;
  send_public_reply: boolean;
  public_reply_messages: string[] | null;
  /** Legacy single-reply column, kept in sync with public_reply_messages[0]. */
  public_reply_message: string | null;
}

export interface DmFlowStepOption {
  label: string;
  target_step_order: number | null;
}

export interface DmFlowStep {
  id: string;
  flow_id: string;
  step_order: number;
  message_text: string;
  expects_reply: boolean;
  intent_map: Partial<Record<"yes" | "no" | "default", number>>;
  collects_email: boolean;
  options: DmFlowStepOption[];
  attachment_url: string | null;
  attachment_type: AttachmentType | null;
  buttons: RuleButton[];
  button_card_title: string | null;
}

export interface DmFlowSession {
  id: string;
  flow_id: string;
  current_step_order: number;
}

export interface InstagramAccountRow {
  id: string;
  instagram_user_id: string;
  username: string | null;
  access_token: string;
}

export type CommentValue = NonNullable<
  NonNullable<NonNullable<InstagramWebhookPayload["entry"]>[number]["changes"]>[number]["value"]
>;
