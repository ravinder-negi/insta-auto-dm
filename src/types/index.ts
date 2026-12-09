export type AttachmentType = "image" | "video" | "audio" | "file";

export interface InstagramAccount {
  id: string;
  profile_id: string | null;
  instagram_user_id: string;
  username: string | null;
  access_token: string;
  is_active: boolean;
  /** Always null for Unified Login system-user tokens, which never expire. */
  token_expires_at: string | null;
  token_refreshed_at: string;
  /** "expired" once Meta rejects the token; only reconnecting clears it. */
  token_status: "active" | "expired";
  token_error: string | null;
  /** Business portfolio picked at Unified Login; the token belongs to it. */
  client_business_id: string | null;
  /** Unified Login configuration the token was issued under. */
  meta_config_id: string | null;
  /** debug_token user_id at connect: the system user, not the person, so it
   *  doesn't match signed_request.user_id in Meta's callbacks. */
  meta_user_id: string | null;
  /** pg_net request id of the pending hourly token health check. */
  token_check_request_id: number | null;
  /** When the last token health check was queued. */
  token_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A link button rendered under the primary DM. */
export interface RuleButton {
  label: string;
  url: string;
}

export interface AutomationRuleFollowup {
  id: string;
  automation_rule_id: string;
  step_order: number;
  delay_minutes: number;
  message: string;
  created_at: string;
}

/** "specific" fires on the rule's keywords, "any" on every comment. */
export type KeywordMatch = "specific" | "any";

export interface AutomationRule {
  id: string;
  instagram_account_id: string;
  name: string;
  trigger_type: string;
  keyword_match: KeywordMatch;
  keywords: string[];
  excluded_keywords: string[];
  /** Legacy single-keyword column, kept in sync with keywords[0]. */
  keyword: string | null;
  /** dm_keyword only: the whole message must be the keyword. */
  keyword_exact: boolean;
  /** dm_keyword only: days before the same person can trigger it again;
   *  null = only once. */
  dm_repeat_after_days: number | null;
  instagram_media_id: string | null;
  /** Only set for a post_share rule scoped to one post — see
   *  components/wizard/shared.ts for why a share is matched by shortcode
   *  rather than instagram_media_id. */
  instagram_media_shortcode: string | null;
  send_delay_seconds: number;
  dm_message: string;
  dm_buttons: RuleButton[];
  dm_button_card_title: string | null;
  /** Authored card caption, independent of the DM text. When set, the DM
   *  text always sends separately, since the card carries its own copy. */
  dm_card_subtitle: string | null;
  /** Generic template default_action: opens this link when the card itself
   *  is tapped, not just one of its buttons. */
  dm_default_action_url: string | null;
  require_follow: boolean;
  follow_prompt_message: string | null;
  collect_email: boolean;
  email_prompt_message: string | null;
  send_public_reply: boolean;
  public_reply_messages: string[];
  /** Legacy single-reply column, kept in sync with public_reply_messages[0]. */
  public_reply_message: string | null;
  attachment_url: string | null;
  attachment_type: AttachmentType | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type ExecutionStatus =
  | "processing"
  | "sent"
  | "failed"
  | "follow_prompt_sent"
  | "email_prompt_sent"
  | "scheduled"
  | "skipped_already_prompted";

export interface AutomationExecution {
  id: string;
  automation_rule_id: string;
  instagram_account_id: string;
  instagram_comment_id: string;
  commenter_instagram_id: string | null;
  commenter_username: string | null;
  instagram_media_id: string | null;
  comment_text: string | null;
  status: ExecutionStatus;
  dm_message: string | null;
  instagram_message_id: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

/** A commenter nudged to follow before the real DM; followed_at is stamped
 *  the next time they trigger the rule while already following. */
export interface AutomationFollowPrompt {
  id: string;
  automation_rule_id: string;
  commenter_instagram_id: string;
  prompted_at: string;
  followed_at: string | null;
}

/** An email captured by a rule's pre-DM email ask. */
export interface AutomationRuleLead {
  id: string;
  automation_rule_id: string;
  instagram_account_id: string;
  ig_sender_id: string;
  email: string;
  collected_at: string;
}

export interface DmFlow {
  id: string;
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
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** intent_map keys are "yes" | "no" | "default"; value is a target step_order, or absent to end the flow. */
export type DmFlowIntentMap = Partial<Record<"yes" | "no" | "default", number>>;

/** Matched against a reply by 1-based position or label text; target_step_order null ends the flow. */
export interface DmFlowStepOption {
  label: string;
  target_step_order: number | null;
}

export interface DmFlowStepButton {
  label: string;
  url: string;
}

export interface DmFlowStep {
  id: string;
  flow_id: string;
  step_order: number;
  message_text: string;
  expects_reply: boolean;
  intent_map: DmFlowIntentMap;
  collects_email: boolean;
  options: DmFlowStepOption[];
  attachment_url: string | null;
  attachment_type: AttachmentType | null;
  followup_enabled: boolean;
  followup_delay_hours: number | null;
  followup_message: string | null;
  /** Only meaningful on a flow's terminal step — see StepsStep.tsx. */
  buttons: DmFlowStepButton[];
  button_card_title: string | null;
  created_at: string;
}

export interface DmFlowLead {
  id: string;
  flow_id: string;
  instagram_account_id: string;
  ig_sender_id: string;
  email: string;
  collected_at: string;
}

export type DmFlowSessionStatus = "active" | "completed" | "expired";

export interface DmFlowSession {
  id: string;
  flow_id: string;
  instagram_account_id: string;
  ig_sender_id: string;
  current_step_order: number;
  status: DmFlowSessionStatus;
  trigger_comment_id: string | null;
  followup_sent_at: string | null;
  started_at: string;
  last_interaction_at: string;
}

/** Singleton row mirroring Meta's `x-app-usage` header (already 0-100 percentages). */
export interface ApiUsage {
  id: number;
  call_count: number | null;
  total_cputime: number | null;
  total_time: number | null;
  updated_at: string;
}

export type ThemeFont = "sans" | "serif" | "mono";
export type ThemeButtonStyle = "pill" | "rounded" | "square";
export type ThemeLayout = "center" | "left";
/** Which public-page layout renders the profile — "original" is the long-standing
 *  two-column layout; "centered"/"noir" are alternate full-page designs. */
export type ThemeTemplate = "original" | "centered" | "noir";

/** Link-in-bio creator profile — 1:1 with auth.users via profiles.id. */
export interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  brand_color: string | null;
  is_published: boolean;
  theme_font: ThemeFont;
  theme_button_style: ThemeButtonStyle;
  theme_layout: ThemeLayout;
  theme_template: ThemeTemplate;
  created_at: string;
  updated_at: string;
}

export type LinkType = "website" | "youtube" | "blog" | "product" | "custom";

/** Display icon for a profile link, independent of its `link_type` category. */
export type LinkIconKey = "link" | "youtube" | "instagram" | "globe" | "mail" | "custom";

/** A single URL in a creator's link-in-bio list. */
export interface ProfileLink {
  id: string;
  profile_id: string;
  title: string;
  subtitle: string | null;
  url: string;
  link_type: LinkType;
  icon: LinkIconKey | null;
  custom_icon_url: string | null;
  is_featured: boolean;
  position: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type SocialPlatform =
  | "instagram"
  | "youtube"
  | "facebook"
  | "x"
  | "tiktok"
  | "linkedin"
  | "email";

/** A creator's connected profile on an external platform. */
export interface ProfileSocial {
  id: string;
  profile_id: string;
  platform: SocialPlatform;
  url: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** A free downloadable resource offered in exchange for a visitor's email. */
export interface LeadMagnet {
  id: string;
  profile_id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  badge_label: string | null;
  cta_label: string | null;
  file_url: string;
  file_name: string | null;
  position: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** What a public profile page may see of a lead magnet: never the file
 *  itself, which is only handed out after an email is submitted. */
export type PublicLeadMagnet = Omit<LeadMagnet, "file_url">;

/** A visitor email captured for a lead magnet. */
export interface LeadMagnetLead {
  id: string;
  lead_magnet_id: string;
  profile_id: string;
  email: string;
  created_at: string;
}

/** A catalog card on a creator's public profile — display only in Phase 2:
 *  no payment, checkout, or orders. `product_url` is an external destination
 *  (e.g. Gumroad); `price`/`currency` are informational. */
export interface Product {
  id: string;
  profile_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  image_urls: string[];
  product_url: string | null;
  cta_label: string | null;
  price: number | null;
  compare_at_price: number | null;
  currency: string;
  is_featured: boolean;
  is_active: boolean;
  is_sold_out: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export type LinkClickTargetType = "profile_link" | "lead_magnet" | "product" | "social";

/** A single page view of a creator's public profile. */
export interface ProfileView {
  id: string;
  profile_id: string;
  referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  created_at: string;
}

/** A click on any clickable element on a creator's public profile. */
export interface LinkClick {
  id: string;
  profile_id: string;
  target_type: LinkClickTargetType;
  target_id: string;
  referrer: string | null;
  created_at: string;
}

/** Single-row app-wide config. */
export interface AppSettings {
  id: number;
  accent_color: string;
  updated_at: string;
}

/** Link-in-Bio items offered inside AutoDM & DM Flow URL/card pickers. */
export interface LinkInBioOptions {
  bioPageUrl: string | null;
  links: {
    id: string;
    title: string;
    subtitle: string | null;
    url: string;
  }[];
  products: {
    id: string;
    name: string;
    description: string | null;
    image_url: string | null;
    product_url: string | null;
  }[];
  leadMagnets: {
    id: string;
    title: string;
    description: string | null;
    url: string | null;
  }[];
}

export type BillingCycle = "monthly" | "yearly";

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "canceled";

/** Numeric quotas (null = unlimited) and boolean feature flags per plan. */
export interface PlanLimits {
  max_accounts: number | null;
  max_rules: number | null;
  max_rule_keywords: number | null;
  max_rule_excluded_keywords: number | null;
  max_rule_public_replies: number;
  max_monthly_dms: number | null;
  max_flows: number | null;
  max_flow_keywords: number | null;
  max_flow_excluded_keywords: number | null;
  max_flow_steps: number | null;
  max_flow_public_replies: number;
  max_links: number | null;
  max_socials: number | null;
  max_lead_magnets: number | null;
  max_products: number | null;
  max_posts: number | null;
  allow_accounts: boolean;
  allow_post_insights: boolean;
  allow_rules: boolean;
  allow_rule_story_reply: boolean;
  allow_rule_post_share: boolean;
  allow_rule_dm_keyword: boolean;
  allow_rule_live_comment: boolean;
  allow_rule_any_media: boolean;
  allow_rule_any_keyword: boolean;
  allow_rule_excluded_keywords: boolean;
  allow_rule_public_reply: boolean;
  allow_rule_follow_gate: boolean;
  allow_rule_email_capture: boolean;
  allow_rule_buttons: boolean;
  allow_rule_card: boolean;
  allow_rule_attachments: boolean;
  allow_rule_followups: boolean;
  allow_flows: boolean;
  allow_flow_any_media: boolean;
  allow_flow_any_keyword: boolean;
  allow_flow_excluded_keywords: boolean;
  allow_flow_branching: boolean;
  allow_flow_options: boolean;
  allow_flow_email_capture: boolean;
  allow_flow_buttons: boolean;
  allow_flow_attachments: boolean;
  allow_flow_followups: boolean;
  allow_flow_public_reply: boolean;
  allow_broadcasts: boolean;
  allow_posts: boolean;
  allow_profile: boolean;
  allow_links: boolean;
  allow_link_custom_icon: boolean;
  allow_socials: boolean;
  allow_lead_magnets: boolean;
  allow_products: boolean;
  allow_product_featured: boolean;
  allow_theme: boolean;
  allow_theme_templates: boolean;
  allow_custom_brand_color: boolean;
  allow_theme_fonts: boolean;
  allow_csv_export: boolean;
  full_analytics: boolean;
  remove_branding: boolean;
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  monthly_price_cents: number;
  yearly_price_cents: number;
  currency: string;
  features: string[];
  limits: PlanLimits;
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
  provider_monthly_id: string | null;
  provider_yearly_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  provider: string | null;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export type PostType = "image" | "video" | "reel" | "story" | "carousel";

export type PostStatus = "draft" | "scheduled" | "publishing" | "published" | "failed";

export interface PostMediaItem {
  url: string;
  media_type: "image" | "video";
  storage_path?: string;
}

export interface PostUserTag {
  username: string;
  x: number;
  y: number;
}

export interface ScheduledPost {
  id: string;
  instagram_account_id: string;
  post_type: PostType;
  caption: string | null;
  media_items: PostMediaItem[];
  cover_url: string | null;
  share_to_feed: boolean;
  alt_text?: string | null;
  collaborators?: string[];
  user_tags?: PostUserTag[];
  status: PostStatus;
  scheduled_at: string | null;
  published_at: string | null;
  ig_container_id: string | null;
  ig_media_id: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}
