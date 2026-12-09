import type { ReactNode } from "react";
import { requireAdminPage } from "@/lib/auth/admin";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import { AdminShell } from "@/features/admin/components/AdminShell";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminPage();

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
