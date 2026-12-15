import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { THEME_COLOR_PRESETS } from "@/features/theme/themeOptions";
import { isBillingEnabled } from "./config";
import { getUserBillingContext } from "./plans";

export type PlanResource =
  | "accounts"
  | "post_insights"
  | "rules"
  | "flows"
  | "broadcasts"
  | "posts"
  | "profile"
  | "links"
  | "socials"
  | "lead_magnets"
  | "products"
  | "theme"
  | "monthly_dms";

export type LimitCheckResult =
  | { allowed: true }
  | {
      allowed: false;
      code: "PLAN_LIMIT_REACHED";
      error: string;
      planName: string;
    };

function blocked(planName: string, message: string): LimitCheckResult {
  return {
    allowed: false,
    code: "PLAN_LIMIT_REACHED",
    error: `${message} Upgrade your ${planName} plan to unlock more.`,
    planName,
  };
}

function startOfCurrentUtcMonthIso(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

async function getOwnedAccountIds(userId: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("instagram_accounts")
    .select("id")
    .eq("profile_id", userId);
  return (data ?? []).map((row) => row.id as string);
}

/** Returns how many automated/broadcast DMs the user has sent in the current UTC month. */
export async function getMonthlyDmUsage(userId: string): Promise<number> {
  const accountIds = await getOwnedAccountIds(userId);
  if (accountIds.length === 0) return 0;

  const admin = createAdminClient();
  const monthStart = startOfCurrentUtcMonthIso();

  const [{ count: execCount }, { count: sentSchedCount }, { count: queuedSchedCount }] =
    await Promise.all([
      admin
        .from("automation_executions")
        .select("id", { count: "exact", head: true })
        .in("instagram_account_id", accountIds)
        .in("status", ["sent", "follow_prompt_sent", "email_prompt_sent"])
        .gte("created_at", monthStart),
      admin
        .from("scheduled_dms")
        .select("id", { count: "exact", head: true })
        .in("instagram_account_id", accountIds)
        .is("automation_execution_id", null)
        .eq("status", "sent")
        .gte("sent_at", monthStart),
      admin
        .from("scheduled_dms")
        .select("id", { count: "exact", head: true })
        .in("instagram_account_id", accountIds)
        .is("automation_execution_id", null)
        .in("status", ["pending", "sending"])
        .gte("created_at", monthStart),
    ]);

  return (execCount ?? 0) + (sentSchedCount ?? 0) + (queuedSchedCount ?? 0);
}

/** Checks whether the user's current plan allows creating or using `resource`. */
export async function checkPlanLimit(
  userId: string,
  resource: PlanResource,
  options?: { needed?: number; featureOnly?: boolean }
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  switch (resource) {
    case "accounts": {
      if (limits.allow_accounts === false) {
        return blocked(
          currentPlan.name,
          `Instagram accounts are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_accounts === null || limits.max_accounts === undefined) {
        return { allowed: true };
      }
      const needed = options?.needed ?? 1;
      const accountIds = await getOwnedAccountIds(userId);
      if (accountIds.length + needed > limits.max_accounts) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_accounts} Instagram ${
            limits.max_accounts === 1 ? "account" : "accounts"
          }.`
        );
      }
      return { allowed: true };
    }

    case "post_insights": {
      if (!limits.allow_post_insights) {
        return blocked(
          currentPlan.name,
          `Instagram post & reel insights are not included in the ${currentPlan.name} plan.`
        );
      }
      return { allowed: true };
    }

    case "rules": {
      if (limits.allow_rules === false) {
        return blocked(
          currentPlan.name,
          `AutoDMs are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_rules === null || limits.max_rules === undefined) {
        return { allowed: true };
      }
      const accountIds = await getOwnedAccountIds(userId);
      const count =
        accountIds.length > 0
          ? ((
              await admin
                .from("automation_rules")
                .select("id", { count: "exact", head: true })
                .in("instagram_account_id", accountIds)
            ).count ?? 0)
          : 0;
      if (count >= limits.max_rules) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_rules} AutoDM ${
            limits.max_rules === 1 ? "rule" : "rules"
          }.`
        );
      }
      return { allowed: true };
    }

    case "flows": {
      if (limits.allow_flows === false) {
        return blocked(
          currentPlan.name,
          `DM Flows are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_flows === null || limits.max_flows === undefined) {
        return { allowed: true };
      }
      const accountIds = await getOwnedAccountIds(userId);
      const count =
        accountIds.length > 0
          ? ((
              await admin
                .from("dm_flows")
                .select("id", { count: "exact", head: true })
                .in("instagram_account_id", accountIds)
            ).count ?? 0)
          : 0;
      if (count >= limits.max_flows) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_flows} DM ${
            limits.max_flows === 1 ? "flow" : "flows"
          }.`
        );
      }
      return { allowed: true };
    }

    case "monthly_dms": {
      if (limits.max_monthly_dms === null || limits.max_monthly_dms === undefined) {
        return { allowed: true };
      }
      const needed = options?.needed ?? 1;
      const used = await getMonthlyDmUsage(userId);
      if (used + needed > limits.max_monthly_dms) {
        return blocked(
          currentPlan.name,
          `You've reached your monthly limit of ${limits.max_monthly_dms.toLocaleString()} DMs (${used.toLocaleString()} sent this month).`
        );
      }
      return { allowed: true };
    }

    case "posts": {
      if (limits.allow_posts === false) {
        return blocked(
          currentPlan.name,
          `Instagram posts & scheduling are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_posts === null || limits.max_posts === undefined) {
        return { allowed: true };
      }
      const accountIds = await getOwnedAccountIds(userId);
      const count =
        accountIds.length > 0
          ? ((
              await admin
                .from("scheduled_posts")
                .select("id", { count: "exact", head: true })
                .in("instagram_account_id", accountIds)
            ).count ?? 0)
          : 0;
      if (count >= limits.max_posts) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_posts} Instagram ${
            limits.max_posts === 1 ? "post" : "posts"
          }.`
        );
      }
      return { allowed: true };
    }

    case "broadcasts": {
      if (!limits.allow_broadcasts) {
        return blocked(
          currentPlan.name,
          `Broadcast DMs are not included in the ${currentPlan.name} plan.`
        );
      }
      return { allowed: true };
    }

    case "lead_magnets": {
      if (!limits.allow_lead_magnets) {
        return blocked(
          currentPlan.name,
          `Lead magnets are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_lead_magnets === null || limits.max_lead_magnets === undefined) {
        return { allowed: true };
      }
      const { count } = await admin
        .from("lead_magnets")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", userId);
      if ((count ?? 0) >= limits.max_lead_magnets) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_lead_magnets} lead ${
            limits.max_lead_magnets === 1 ? "magnet" : "magnets"
          }.`
        );
      }
      return { allowed: true };
    }

    case "profile": {
      if (limits.allow_profile === false) {
        return blocked(
          currentPlan.name,
          `Creator profile is not included in the ${currentPlan.name} plan.`
        );
      }
      return { allowed: true };
    }

    case "links": {
      if (limits.allow_links === false) {
        return blocked(
          currentPlan.name,
          `Link-in-bio links are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_links === null || limits.max_links === undefined) {
        return { allowed: true };
      }
      const { count } = await admin
        .from("profile_links")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", userId);
      if ((count ?? 0) >= limits.max_links) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_links} ${
            limits.max_links === 1 ? "link" : "links"
          }.`
        );
      }
      return { allowed: true };
    }

    case "socials": {
      if (limits.allow_socials === false) {
        return blocked(
          currentPlan.name,
          `Social accounts are not included in the ${currentPlan.name} plan.`
        );
      }
      if (
        !options?.featureOnly &&
        options?.needed !== undefined &&
        limits.max_socials !== null &&
        limits.max_socials !== undefined &&
        options.needed > limits.max_socials
      ) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_socials} active social ${
            limits.max_socials === 1 ? "account" : "accounts"
          }.`
        );
      }
      return { allowed: true };
    }

    case "theme": {
      if (limits.allow_theme === false) {
        return blocked(
          currentPlan.name,
          `Link-in-bio design is not included in the ${currentPlan.name} plan.`
        );
      }
      return { allowed: true };
    }

    case "products": {
      if (!limits.allow_products) {
        return blocked(
          currentPlan.name,
          `Products are not included in the ${currentPlan.name} plan.`
        );
      }
      if (options?.featureOnly) {
        return { allowed: true };
      }
      if (limits.max_products === null || limits.max_products === undefined) {
        return { allowed: true };
      }
      const { count } = await admin
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", userId);
      if ((count ?? 0) >= limits.max_products) {
        return blocked(
          currentPlan.name,
          `Your ${currentPlan.name} plan allows up to ${limits.max_products} ${
            limits.max_products === 1 ? "product" : "products"
          }.`
        );
      }
      return { allowed: true };
    }
  }
}

export interface RuleFeatureCheckInput {
  trigger_type: string;
  instagram_media_id: string | null;
  instagram_media_shortcode: string | null;
  keyword_match: string;
  keywords: string[];
  excluded_keywords: string[];
  send_public_reply: boolean;
  public_reply_messages: string[];
  require_follow: boolean;
  collect_email: boolean;
  dm_buttons: unknown[];
  dm_card_subtitle: string | null;
  dm_default_action_url: string | null;
  attachment_url: string | null;
  followup_count: number;
}

/** Checks whether all inner AutoDM features used by a rule are allowed on the user's plan. */
export async function checkRulePlanFeatures(
  userId: string,
  input: RuleFeatureCheckInput
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  if (input.trigger_type === "story_reply" && !limits.allow_rule_story_reply) {
    return blocked(currentPlan.name, `Story reply AutoDMs are not included in the ${currentPlan.name} plan.`);
  }
  if (input.trigger_type === "post_share" && !limits.allow_rule_post_share) {
    return blocked(currentPlan.name, `Post/Reel share AutoDMs are not included in the ${currentPlan.name} plan.`);
  }
  if (input.trigger_type === "dm_keyword" && !limits.allow_rule_dm_keyword) {
    return blocked(currentPlan.name, `DM keyword triggers are not included in the ${currentPlan.name} plan.`);
  }
  if (input.trigger_type === "live_comment" && !limits.allow_rule_live_comment) {
    return blocked(currentPlan.name, `Live comment AutoDMs are not included in the ${currentPlan.name} plan.`);
  }

  const supportsMediaScope =
    input.trigger_type === "comment_keyword" ||
    input.trigger_type === "story_reply" ||
    input.trigger_type === "post_share";
  const isAnyMedia = !input.instagram_media_id && !input.instagram_media_shortcode;
  if (supportsMediaScope && isAnyMedia && !limits.allow_rule_any_media) {
    return blocked(
      currentPlan.name,
      `All-posts / account-wide AutoDMs are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    input.trigger_type !== "post_share" &&
    input.keyword_match === "any" &&
    !limits.allow_rule_any_keyword
  ) {
    return blocked(
      currentPlan.name,
      `"Any comment / reply" triggers are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    limits.max_rule_keywords !== null &&
    limits.max_rule_keywords !== undefined &&
    input.keywords.length > limits.max_rule_keywords
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_rule_keywords} trigger ${
        limits.max_rule_keywords === 1 ? "keyword" : "keywords"
      } per AutoDM.`
    );
  }

  if (input.excluded_keywords.length > 0 && !limits.allow_rule_excluded_keywords) {
    return blocked(
      currentPlan.name,
      `Excluded keywords are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    limits.max_rule_excluded_keywords !== null &&
    limits.max_rule_excluded_keywords !== undefined &&
    input.excluded_keywords.length > limits.max_rule_excluded_keywords
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_rule_excluded_keywords} excluded ${
        limits.max_rule_excluded_keywords === 1 ? "keyword" : "keywords"
      } per AutoDM.`
    );
  }

  if (input.send_public_reply && !limits.allow_rule_public_reply) {
    return blocked(
      currentPlan.name,
      `Public comment auto-replies are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    input.send_public_reply &&
    input.public_reply_messages.length > limits.max_rule_public_replies
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_rule_public_replies} public comment ${
        limits.max_rule_public_replies === 1 ? "reply" : "replies"
      } per AutoDM.`
    );
  }

  if (input.require_follow && !limits.allow_rule_follow_gate) {
    return blocked(
      currentPlan.name,
      `Follow-gate ("Ask to follow first") is not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.collect_email && !limits.allow_rule_email_capture) {
    return blocked(
      currentPlan.name,
      `Email capture inside AutoDMs is not included in the ${currentPlan.name} plan.`
    );
  }

  const hasCardFeatures = Boolean(
    input.dm_card_subtitle ||
      input.dm_default_action_url ||
      (input.dm_buttons.length > 0 && input.attachment_url)
  );
  if (hasCardFeatures && !limits.allow_rule_card) {
    return blocked(
      currentPlan.name,
      `Rich Card DM templates are not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.dm_buttons.length > 0 && !hasCardFeatures && !limits.allow_rule_buttons) {
    return blocked(
      currentPlan.name,
      `DM link buttons are not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.attachment_url && input.dm_buttons.length === 0 && !limits.allow_rule_attachments) {
    return blocked(
      currentPlan.name,
      `Media attachments in AutoDMs are not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.followup_count > 0 && !limits.allow_rule_followups) {
    return blocked(
      currentPlan.name,
      `Follow-up DM messages are not included in the ${currentPlan.name} plan.`
    );
  }

  return { allowed: true };
}

export interface FlowFeatureCheckInput {
  instagram_media_id: string | null;
  keyword_match: string;
  keywords: string[];
  excluded_keywords: string[];
  send_public_reply: boolean;
  public_reply_messages: string[];
  steps: {
    expects_reply: boolean;
    collects_email: boolean;
    options: unknown[];
    attachment_url: string | null;
    followup_enabled: boolean;
    buttons: unknown[];
  }[];
}

/** Checks whether all inner DM Flow features used by a flow are allowed on the user's plan. */
export async function checkFlowPlanFeatures(
  userId: string,
  input: FlowFeatureCheckInput
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  if (!input.instagram_media_id && !limits.allow_flow_any_media) {
    return blocked(
      currentPlan.name,
      `All-posts / account-wide DM Flows are not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.keyword_match === "any" && !limits.allow_flow_any_keyword) {
    return blocked(
      currentPlan.name,
      `"Any comment" triggers for DM Flows are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    limits.max_flow_keywords !== null &&
    limits.max_flow_keywords !== undefined &&
    input.keywords.length > limits.max_flow_keywords
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_flow_keywords} trigger ${
        limits.max_flow_keywords === 1 ? "keyword" : "keywords"
      } per DM Flow.`
    );
  }

  if (input.excluded_keywords.length > 0 && !limits.allow_flow_excluded_keywords) {
    return blocked(
      currentPlan.name,
      `Excluded keywords in DM Flows are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    limits.max_flow_excluded_keywords !== null &&
    limits.max_flow_excluded_keywords !== undefined &&
    input.excluded_keywords.length > limits.max_flow_excluded_keywords
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_flow_excluded_keywords} excluded ${
        limits.max_flow_excluded_keywords === 1 ? "keyword" : "keywords"
      } per DM Flow.`
    );
  }

  if (
    limits.max_flow_steps !== null &&
    limits.max_flow_steps !== undefined &&
    input.steps.length > limits.max_flow_steps
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_flow_steps} ${
        limits.max_flow_steps === 1 ? "step" : "steps"
      } per DM Flow.`
    );
  }

  for (const step of input.steps) {
    if (step.buttons.length > 0 && !limits.allow_flow_buttons) {
      return blocked(
        currentPlan.name,
        `Link buttons in DM Flows are not included in the ${currentPlan.name} plan.`
      );
    }
    if (step.attachment_url && !limits.allow_flow_attachments) {
      return blocked(
        currentPlan.name,
        `Media attachments in DM Flows are not included in the ${currentPlan.name} plan.`
      );
    }
    if (step.expects_reply && step.collects_email && !limits.allow_flow_email_capture) {
      return blocked(
        currentPlan.name,
        `Email capture in DM Flows is not included in the ${currentPlan.name} plan.`
      );
    }
    if (
      step.expects_reply &&
      !step.collects_email &&
      step.options.length > 0 &&
      !limits.allow_flow_options
    ) {
      return blocked(
        currentPlan.name,
        `"Ask options" choice menus are not included in the ${currentPlan.name} plan.`
      );
    }
    if (
      step.expects_reply &&
      !step.collects_email &&
      step.options.length === 0 &&
      !limits.allow_flow_branching
    ) {
      return blocked(
        currentPlan.name,
        `"Wait & branch" intent routing is not included in the ${currentPlan.name} plan.`
      );
    }
    if (step.expects_reply && step.followup_enabled && !limits.allow_flow_followups) {
      return blocked(
        currentPlan.name,
        `No-reply follow-up nudges in DM Flows are not included in the ${currentPlan.name} plan.`
      );
    }
  }

  if (input.send_public_reply && !limits.allow_flow_public_reply) {
    return blocked(
      currentPlan.name,
      `Public comment auto-replies in DM Flows are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    input.send_public_reply &&
    input.public_reply_messages.length > limits.max_flow_public_replies
  ) {
    return blocked(
      currentPlan.name,
      `Your ${currentPlan.name} plan allows up to ${limits.max_flow_public_replies} public comment ${
        limits.max_flow_public_replies === 1 ? "reply" : "replies"
      } per DM Flow.`
    );
  }

  return { allowed: true };
}

/** Checks whether inner Link-in-bio link features used by a link are allowed on the user's plan. */
export async function checkLinkPlanFeatures(
  userId: string,
  input: { icon: string | null; custom_icon_url: string | null }
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  if ((input.icon === "custom" || Boolean(input.custom_icon_url)) && !limits.allow_link_custom_icon) {
    return blocked(
      currentPlan.name,
      `Custom link icon uploads are not included in the ${currentPlan.name} plan.`
    );
  }

  return { allowed: true };
}

/** Checks whether inner Link-in-bio product features used by a product are allowed on the user's plan. */
export async function checkProductPlanFeatures(
  userId: string,
  input: { is_featured: boolean }
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  if (input.is_featured && !limits.allow_product_featured) {
    return blocked(
      currentPlan.name,
      `Featured product badges are not included in the ${currentPlan.name} plan.`
    );
  }

  return { allowed: true };
}

/** Checks whether Design & theme customizations are allowed on the user's plan. */
export async function checkThemePlanFeatures(
  userId: string,
  input: {
    theme_template: string;
    theme_font: string;
    brand_color: string | null;
  }
): Promise<LimitCheckResult> {
  if (!isBillingEnabled) return { allowed: true };
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  if (input.theme_template !== "original" && !limits.allow_theme_templates) {
    return blocked(
      currentPlan.name,
      `Premium templates (Centered & Noir) are not included in the ${currentPlan.name} plan.`
    );
  }

  if (
    input.brand_color &&
    !(THEME_COLOR_PRESETS as readonly string[]).includes(input.brand_color.toUpperCase()) &&
    !limits.allow_custom_brand_color
  ) {
    return blocked(
      currentPlan.name,
      `Custom hex brand colors are not included in the ${currentPlan.name} plan.`
    );
  }

  if (input.theme_font !== "sans" && !limits.allow_theme_fonts) {
    return blocked(
      currentPlan.name,
      `Custom fonts (Serif & Mono) are not included in the ${currentPlan.name} plan.`
    );
  }

  return { allowed: true };
}
