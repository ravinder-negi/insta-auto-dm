import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import { normalizePlan } from "@/lib/plans/limits";
import { AdminPlanForm } from "@/features/admin/plans/components/AdminPlanForm";
import type { Plan } from "@/types";

export default async function EditAdminPlanPage(props: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await props.params;
  const admin = createAdminClient();

  const { data: plan } = await admin
    .from("plans")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!plan) {
    notFound();
  }

  const normalized = normalizePlan(plan as Plan);

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <AdminPlanForm plan={normalized} nextSortOrder={normalized.sort_order} />
    </div>
  );
}
