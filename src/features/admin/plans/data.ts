import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePlan } from "@/lib/plans/limits";
import type { Plan, Subscription } from "@/types";

export interface AdminUserSummary {
  id: string;
  email: string;
  display_name: string | null;
  joined_at: string | null;
  subscription: Subscription | null;
}

export interface PlanUsageCount {
  activeUsers: number;
  trialingUsers: number;
  subRows: number;
}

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

export async function getAdminPlansAndUsage() {
  const admin = createAdminClient();
  const [{ data: plans }, { data: subPlanRows }, usageResult] = await Promise.all([
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
    admin.from("subscriptions").select("plan_id, status"),
    admin.rpc("admin_plan_usage_summary"),
  ]);

  const normalizedPlans = ((plans ?? []) as Plan[]).map(normalizePlan);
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
    allUsersCount = Math.max(profileCount ?? 0, entitledCount);
    if (fallbackFreeId) {
      const freeEntry = (planUsageById[fallbackFreeId] ??= {
        activeUsers: 0,
        trialingUsers: 0,
        subRows: 0,
      });
      freeEntry.activeUsers += Math.max(0, allUsersCount - entitledCount);
    }
  }

  return { normalizedPlans, planUsageById, allUsersCount };
}

export async function getAdminPaginatedUsers({
  page,
  pageSize,
  searchQuery,
  planFilter,
}: {
  page: number;
  pageSize: number;
  searchQuery: string;
  planFilter: string;
}): Promise<{ users: AdminUserSummary[]; filteredUsersTotal: number }> {
  const admin = createAdminClient();
  const rpcResult = await admin.rpc("admin_list_users", {
    search_query: searchQuery,
    page_num: page,
    page_size: pageSize,
    filter_plan_id: planFilter || null,
  });

  let pagedUsers: {
    id: string;
    email: string;
    display_name: string | null;
    joined_at: string | null;
  }[] = [];
  let filteredUsersTotal = 0;

  if (!rpcResult.error && Array.isArray(rpcResult.data)) {
    const rows = rpcResult.data as RpcUserRow[];
    pagedUsers = rows.map((r) => ({
      id: r.id,
      email: r.email,
      display_name: r.display_name,
      joined_at: null,
    }));
    filteredUsersTotal = Number(rows[0]?.total_count ?? 0);
  } else {
    const { data: authUsersData } = await admin.auth.admin.listUsers({
      page,
      perPage: pageSize,
    });
    const rawUsers = authUsersData?.users ?? [];
    const filtered = searchQuery
      ? rawUsers.filter((u) =>
          (u.email ?? "").toLowerCase().includes(searchQuery.toLowerCase())
        )
      : rawUsers;
    const ids = filtered.map((u) => u.id);
    const { data: profiles } = ids.length
      ? await admin.from("profiles").select("id, display_name, created_at").in("id", ids)
      : { data: [] };
    const profileMap = new Map<
      string,
      { display_name: string | null; created_at: string | null }
    >(
      (profiles ?? []).map((p) => [
        p.id,
        { display_name: p.display_name ?? null, created_at: p.created_at ?? null },
      ])
    );
    pagedUsers = filtered.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      display_name: profileMap.get(u.id)?.display_name ?? null,
      joined_at: profileMap.get(u.id)?.created_at ?? u.created_at ?? null,
    }));
    filteredUsersTotal =
      authUsersData && "total" in authUsersData && typeof authUsersData.total === "number"
        ? authUsersData.total
        : pagedUsers.length;
  }

  const userIds = pagedUsers.map((u) => u.id);
  const [{ data: pageSubscriptions }, { data: pageProfiles }] = userIds.length
    ? await Promise.all([
        admin.from("subscriptions").select("*").in("user_id", userIds),
        admin.from("profiles").select("id, created_at").in("id", userIds),
      ])
    : [{ data: [] }, { data: [] }];

  const subByUser = new Map<string, Subscription>();
  for (const sub of (pageSubscriptions ?? []) as Subscription[]) {
    subByUser.set(sub.user_id, sub);
  }

  const joinedByUser = new Map<string, string>();
  for (const p of (pageProfiles ?? []) as { id: string; created_at: string | null }[]) {
    if (p.created_at) joinedByUser.set(p.id, p.created_at);
  }

  const users: AdminUserSummary[] = pagedUsers.map((u) => ({
    id: u.id,
    email: u.email,
    display_name: u.display_name,
    joined_at: u.joined_at ?? joinedByUser.get(u.id) ?? null,
    subscription: subByUser.get(u.id) ?? null,
  }));

  return { users, filteredUsersTotal };
}
