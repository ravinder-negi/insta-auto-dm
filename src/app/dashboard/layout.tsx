import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { signOut } from "@/features/auth/actions/login";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ReconnectBanner } from "@/components/layout/ReconnectBanner";
import { getUserBillingContext } from "@/lib/billing/plans";

export default async function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: expiredAccounts }, { data: adminRow }, billing] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single(),
    supabase
      .from("instagram_accounts")
      .select("username, instagram_user_id")
      .eq("token_status", "expired"),
    supabase
      .from("admin_users")
      .select("id")
      .eq("id", user.id)
      .maybeSingle(),
    getUserBillingContext(user.id),
  ]);

  return (
    <DashboardShell
      userEmail={user.email ?? ""}
      displayName={profile?.display_name ?? null}
      isAdmin={Boolean(adminRow)}
      plans={billing.plans}
      currentPlan={billing.currentPlan}
      currentPlanId={billing.currentPlan.id}
      subscription={billing.subscription}
      signOutAction={signOut}
    >
      <ReconnectBanner
        handles={(expiredAccounts ?? []).map(
          (account) => account.username ?? account.instagram_user_id
        )}
      />
      {children}
    </DashboardShell>
  );
}
