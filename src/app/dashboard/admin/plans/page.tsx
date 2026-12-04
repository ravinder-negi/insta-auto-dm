import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import {
  AdminPlansClient,
  type AdminUserSummary,
} from "@/features/admin/plans/components/AdminPlansClient";
import type { Plan, Subscription } from "@/types";

const PAGE_SIZE = 100;

interface RpcUserRow {
  id: string;
  email: string;
  display_name: string | null;
  total_count: number;
}

export default async function AdminPlansPage(props: {
  searchParams: Promise<{ tab?: string; page?: string; q?: string }>;
}) {
  await requireAdminPage();
  const params = await props.searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const searchQuery = (params.q ?? "").trim();
  const initialTab = params.tab === "subscribers" ? "subscribers" : "plans";

  const admin = createAdminClient();

  const [{ data: plans }, { data: subPlanRows }, rpcResult] = await Promise.all([
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
    admin.from("subscriptions").select("plan_id"),
    admin.rpc("admin_list_users", {
      search_query: searchQuery,
      page_num: page,
      page_size: PAGE_SIZE,
    }),
  ]);

  const subscriberCounts: Record<string, number> = {};
  for (const row of subPlanRows ?? []) {
    if (row.plan_id) {
      subscriberCounts[row.plan_id] = (subscriberCounts[row.plan_id] ?? 0) + 1;
    }
  }

  let pagedUsers: { id: string; email: string; display_name: string | null }[] = [];
  let totalUsers = 0;

  if (!rpcResult.error && Array.isArray(rpcResult.data)) {
    const rows = rpcResult.data as RpcUserRow[];
    pagedUsers = rows.map((r) => ({
      id: r.id,
      email: r.email,
      display_name: r.display_name,
    }));
    totalUsers = Number(rows[0]?.total_count ?? 0);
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
    totalUsers =
      authUsersData && "total" in authUsersData && typeof authUsersData.total === "number"
        ? authUsersData.total
        : pagedUsers.length;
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
        plans={(plans ?? []) as Plan[]}
        users={users}
        subscriberCounts={subscriberCounts}
        initialTab={initialTab}
        currentPage={page}
        pageSize={PAGE_SIZE}
        totalUsers={totalUsers}
        initialSearch={searchQuery}
      />
    </div>
  );
}
