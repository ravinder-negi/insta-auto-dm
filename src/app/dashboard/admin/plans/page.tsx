import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth/admin";
import { getAdminPlansAndUsage } from "@/features/admin/plans/data";
import { AdminPlansClient } from "@/features/admin/plans/components/AdminPlansClient";

export default async function AdminPlansPage(props: {
  searchParams: Promise<{ tab?: string; page?: string; q?: string; plan?: string }>;
}) {
  await requireAdminPage();
  const params = await props.searchParams;

  if (params.tab === "subscribers") {
    const next = new URLSearchParams();
    if (params.page) next.set("page", params.page);
    if (params.q) next.set("q", params.q);
    if (params.plan) next.set("plan", params.plan);
    const qs = next.toString();
    redirect(qs ? `/dashboard/admin/users?${qs}` : "/dashboard/admin/users");
  }

  const { normalizedPlans, planUsageById } = await getAdminPlansAndUsage();

  return <AdminPlansClient plans={normalizedPlans} planUsageById={planUsageById} />;
}
