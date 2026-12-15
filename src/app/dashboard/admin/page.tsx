import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AdminOverviewClient,
  type OverviewPlanSummary,
  type OverviewRecentMessage,
} from "@/features/admin/overview/components/AdminOverviewClient";
import type { Plan } from "@/types";

interface RpcUsageRow {
  plan_id: string;
  active_users: number;
  trialing_users: number;
  total_users: number;
}

export default async function AdminOverviewPage() {
  const user = await requireAdminPage();
  const admin = createAdminClient();

  const [
    profilesRes,
    accountsTotalRes,
    accountsActiveRes,
    rulesActiveRes,
    flowsActiveRes,
    executionsSentRes,
    messagesCountRes,
    recentMessagesRes,
    plansRes,
    usageRes,
    adminsRes,
  ] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("instagram_accounts").select("id", { count: "exact", head: true }),
    admin
      .from("instagram_accounts")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin
      .from("automation_rules")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin
      .from("dm_flows")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    admin
      .from("automation_executions")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent"),
    admin.from("contact_messages").select("id", { count: "exact", head: true }),
    admin
      .from("contact_messages")
      .select("id, name, email, message, created_at")
      .order("created_at", { ascending: false })
      .limit(3),
    admin.from("plans").select("id, name, slug, is_active, is_popular, sort_order").order("sort_order", { ascending: true }),
    admin.rpc("admin_plan_usage_summary"),
    admin.from("admin_users").select("id", { count: "exact", head: true }),
  ]);

  const usageMap = new Map<string, RpcUsageRow>();
  let totalFromRpc = 0;
  if (!usageRes.error && Array.isArray(usageRes.data)) {
    for (const row of usageRes.data as RpcUsageRow[]) {
      usageMap.set(row.plan_id, row);
      totalFromRpc = Number(row.total_users ?? totalFromRpc);
    }
  }

  const plans = (plansRes.data ?? []) as Pick<
    Plan,
    "id" | "name" | "slug" | "is_active" | "is_popular" | "sort_order"
  >[];

  const totalUsers = Math.max(profilesRes.count ?? 0, totalFromRpc);

  const planBreakdown: OverviewPlanSummary[] = plans.map((plan) => {
    const usage = usageMap.get(plan.id);
    const activeUsers = Number(usage?.active_users ?? 0);
    const trialingUsers = Number(usage?.trialing_users ?? 0);
    return {
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      isActive: plan.is_active,
      isPopular: plan.is_popular,
      activeUsers,
      trialingUsers,
    };
  });

  const paidUsers = planBreakdown.reduce(
    (sum, plan) => sum + (plan.slug !== "free" ? plan.activeUsers : 0),
    0
  );

  return (
    <AdminOverviewClient
      stats={{
        totalUsers,
        paidUsers,
        totalPlans: plans.length,
        activePlans: plans.filter((p) => p.is_active).length,
        connectedAccounts: accountsTotalRes.count ?? 0,
        activeAccounts: accountsActiveRes.count ?? 0,
        activeRules: rulesActiveRes.count ?? 0,
        activeFlows: flowsActiveRes.count ?? 0,
        sentDms: executionsSentRes.count ?? 0,
        contactMessages: messagesCountRes.count ?? 0,
      }}
      planBreakdown={planBreakdown}
      recentMessages={(recentMessagesRes.data ?? []) as OverviewRecentMessage[]}
      adminCount={adminsRes.count ?? 1}
      currentAdminEmail={user.email ?? "Admin"}
    />
  );
}
