import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserBillingContext } from "./plans";

export type PlanResource =
  | "accounts"
  | "rules"
  | "flows"
  | "broadcasts"
  | "lead_magnets"
  | "products"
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

  const [{ count: execCount }, { count: schedCount }] = await Promise.all([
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
  ]);

  return (execCount ?? 0) + (schedCount ?? 0);
}

/** Checks whether the user's current plan allows creating or using `resource`. */
export async function checkPlanLimit(
  userId: string,
  resource: PlanResource,
  options?: { needed?: number }
): Promise<LimitCheckResult> {
  const admin = createAdminClient();
  const { currentPlan } = await getUserBillingContext(userId, admin);
  const limits = currentPlan.limits;

  switch (resource) {
    case "accounts": {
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

    case "rules": {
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
      return { allowed: true };
    }

    case "products": {
      if (!limits.allow_products) {
        return blocked(
          currentPlan.name,
          `Products are not included in the ${currentPlan.name} plan.`
        );
      }
      return { allowed: true };
    }
  }
}
