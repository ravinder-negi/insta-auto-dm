import { requireAdminPage } from "@/lib/auth/admin";
import { getAdminPaginatedUsers, getAdminPlansAndUsage } from "@/features/admin/plans/data";
import { AdminUsersClient } from "@/features/admin/users/components/AdminUsersClient";

const PAGE_SIZE = 100;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminUsersPage(props: {
  searchParams: Promise<{ page?: string; q?: string; plan?: string }>;
}) {
  await requireAdminPage();
  const params = await props.searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const searchQuery = (params.q ?? "").trim();
  const planFilter =
    params.plan && UUID_REGEX.test(params.plan.trim()) ? params.plan.trim() : "";

  const [{ normalizedPlans, planUsageById, allUsersCount }, { users, filteredUsersTotal }] =
    await Promise.all([
      getAdminPlansAndUsage(),
      getAdminPaginatedUsers({
        page,
        pageSize: PAGE_SIZE,
        searchQuery,
        planFilter,
      }),
    ]);

  return (
    <AdminUsersClient
      plans={normalizedPlans}
      users={users}
      planUsageById={planUsageById}
      allUsersCount={allUsersCount}
      filteredUsersTotal={filteredUsersTotal}
      currentPage={page}
      pageSize={PAGE_SIZE}
      initialSearch={searchQuery}
      initialPlanFilter={planFilter}
    />
  );
}
