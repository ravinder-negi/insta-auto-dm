import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import { normalizePlan } from "@/lib/plans/limits";
import {
  AdminPlansClient,
  type AdminUserSummary,
  type PlanUsageCount,
} from "@/features/admin/plans/components/AdminPlansClient";
import type { Plan, Subscription } from "@/types";

const PAGE_SIZE = 100;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RpcUserRow {
  id: string;
  email: string;
  display_name: string | null;
  total_count: number;
}

interface RpcUsageRow {
  plan_id: string;
  active_users: number;
  trialing_users: number;
  sub_rows: number;
  total_users: number;
}

export default async function AdminPlansPage(props: {
  searchParams: Promise<{ tab?: string; page?: string; q?: string; plan?: string }>;
}) {
  await requireAdminPage();
  const params = await props.searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const searchQuery = (params.q ?? "").trim();
  const planFilter =
    params.plan && UUID_REGEX.test(params.plan.trim()) ? params.plan.trim() : "";
  const initialTab = params.tab === "subscribers" ? "subscribers" : "plans";

  const admin = createAdminClient();

  const [{ data: plans }, { data: subPlanRows }, usageResult, rpcResult] = await Promise.all([
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
    admin.from("subscriptions").select("plan_id, status"),
    admin.rpc("admin_plan_usage_summary"),
    admin.rpc("admin_list_users", {
      search_query: searchQuery,
      page_num: page,
      page_size: PAGE_SIZE,
      filter_plan_id: planFilter || null,
    }),
  ]);

  const normalizedPlans = ((plans ?? []) as Plan[]).map(normalizePlan);

  let pagedUsers: { id: string; email: string; display_name: string | null }[] = [];
  let filteredUsersTotal = 0;

  if (!rpcResult.error && Array.isArray(rpcResult.data)) {
    const rows = rpcResult.data as RpcUserRow[];
    pagedUsers = rows.map((r) => ({
      id: r.id,
      email: r.email,
      display_name: r.display_name,
    }));
    filteredUsersTotal = Number(rows[0]?.total_count ?? 0);
  } else {
    // Graceful fallback if the admin_list_users RPC migration hasn't been applied yet.
    const { data: authUsersData } = await admin.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    });
    const rawUsers = authUsersData?.users ?? [];
    const filtered = searchQuery
      ? rawUsers.filter((u) =>
          (u.email ?? "").toLowerCase().includes(searchQuery.toLowerCase())
        )
      : rawUsers;
    const ids = filtered.map((u) => u.id);
    const { data: profiles } = ids.length
      ? await admin.from("profiles").select("id, display_name").in("id", ids)
      : { data: [] };
    const nameMap = new Map<string, string | null>(
      (profiles ?? []).map((p) => [p.id, p.display_name ?? null])
    );
    pagedUsers = filtered.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      display_name: nameMap.get(u.id) ?? null,
    }));
    filteredUsersTotal =
      authUsersData && "total" in authUsersData && typeof authUsersData.total === "number"
        ? authUsersData.total
        : pagedUsers.length;
  }

  const planUsageById: Record<string, PlanUsageCount> = {};
  let allUsersCount = 0;

  if (!usageResult.error && Array.isArray(usageResult.data) && usageResult.data.length > 0) {
    for (const row of usageResult.data as RpcUsageRow[]) {
      planUsageById[row.plan_id] = {
        activeUsers: Number(row.active_users ?? 0),
        trialingUsers: Number(row.trialing_users ?? 0),
        subRows: Number(row.sub_rows ?? 0),
      };
      allUsersCount = Number(row.total_users ?? allUsersCount);
    }
  } else {
    // Fallback calculation if admin_plan_usage_summary RPC hasn't been applied yet.
    const fallbackFreeId =
      normalizedPlans.find((p) => p.slug === "free")?.id ??
      normalizedPlans.find((p) => p.is_active)?.id ??
      normalizedPlans[0]?.id ??
      "";
    let entitledCount = 0;
    for (const row of subPlanRows ?? []) {
      const pid = row.plan_id as string | null;
      if (!pid) continue;
      const entry = (planUsageById[pid] ??= {
        activeUsers: 0,
        trialingUsers: 0,
        subRows: 0,
      });
      entry.subRows += 1;
      if (row.status === "active" || row.status === "trialing") {
        entry.activeUsers += 1;
        entitledCount += 1;
        if (row.status === "trialing") entry.trialingUsers += 1;
      }
    }
    const { count: profileCount } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true });
    allUsersCount = Math.max(profileCount ?? 0, filteredUsersTotal, entitledCount);
    if (fallbackFreeId) {
      const freeEntry = (planUsageById[fallbackFreeId] ??= {
        activeUsers: 0,
        trialingUsers: 0,
        subRows: 0,
      });
      freeEntry.activeUsers += Math.max(0, allUsersCount - entitledCount);
    }
  }

  const userIds = pagedUsers.map((u) => u.id);
  const { data: pageSubscriptions } = userIds.length
    ? await admin.from("subscriptions").select("*").in("user_id", userIds)
    : { data: [] };

  const subByUser = new Map<string, Subscription>();
  for (const sub of (pageSubscriptions ?? []) as Subscription[]) {
    subByUser.set(sub.user_id, sub);
  }

  const users: AdminUserSummary[] = pagedUsers.map((u) => ({
    id: u.id,
    email: u.email,
    display_name: u.display_name,
    subscription: subByUser.get(u.id) ?? null,
  }));

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <AdminPlansClient
        plans={normalizedPlans}
        users={users}
        planUsageById={planUsageById}
        allUsersCount={allUsersCount}
        filteredUsersTotal={filteredUsersTotal}
        initialTab={initialTab}
        currentPage={page}
        pageSize={PAGE_SIZE}
        initialSearch={searchQuery}
        initialPlanFilter={planFilter}
      />
    </div>
  );
}
