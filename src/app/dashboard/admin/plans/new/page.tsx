import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import { AdminPlanForm } from "@/features/admin/plans/components/AdminPlanForm";

export default async function NewAdminPlanPage() {
  await requireAdminPage();
  const admin = createAdminClient();
  const { count } = await admin
    .from("plans")
    .select("id", { count: "exact", head: true });

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <AdminPlanForm plan={null} nextSortOrder={(count ?? 0) + 1} />
    </div>
  );
}
