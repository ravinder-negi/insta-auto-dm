import { BillingStatusBanner } from "@/components/billing/BillingStatusBanner";
import { signOut } from "@/features/auth/actions/login";
import { createClient } from "@/lib/supabase/server";
import { isBillingEnabled } from "@/lib/billing/config";
import { getMonthlyDmUsage } from "@/lib/billing/limits";
import { getUserBillingContext } from "@/lib/billing/plans";
import { syncStripeCheckoutSessionForUser } from "@/lib/billing/subscriptions";
import { linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";
import {
  AccountIdentityCard,
  ConnectedAccountsCard,
  DangerZoneCard,
  PlanUsageCard,
  SecuritySessionCard,
  SettingsHero,
  type SettingsAccountSummary,
} from "@/features/settings/components/SettingsCards";

function resolveAuthProvider(user: {
  app_metadata?: Record<string, unknown>;
} | null): { label: string; hasPassword: boolean } {
  const providers = Array.isArray(user?.app_metadata?.providers)
    ? user.app_metadata.providers.filter((p): p is string => typeof p === "string")
    : [];
  const primary =
    typeof user?.app_metadata?.provider === "string"
      ? user.app_metadata.provider
      : providers[0] ?? "email";

  const hasPassword = primary === "email" || providers.includes("email");
  const label =
    primary === "email"
      ? "Email & password"
      : primary.charAt(0).toUpperCase() + primary.slice(1);

  return { label, hasPassword };
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabase = await createClient();

  const [{ data: { user } }, resolvedSearchParams] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
  ]);

  const rawBillingStatus = resolvedSearchParams.billing;
  const billingStatus =
    rawBillingStatus === "success" || rawBillingStatus === "canceled"
      ? rawBillingStatus
      : null;
  const rawSessionId = resolvedSearchParams.session_id;
  const sessionId = typeof rawSessionId === "string" ? rawSessionId.trim() : "";

  let checkoutSyncResult: { synced: boolean; error?: string } | null = null;
  if (user && billingStatus === "success" && sessionId) {
    checkoutSyncResult = await syncStripeCheckoutSessionForUser(user.id, sessionId);
  }

  const [profileResult, accountRowsResult, billing, monthlyDmCount] = await Promise.all([
    user
      ? supabase
          .from("profiles")
          .select("display_name, username, avatar_url, is_published")
          .eq("id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase
          .from("instagram_accounts")
          .select("id, username, instagram_user_id, is_active, token_status, created_at")
          .eq("profile_id", user.id)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as SettingsAccountSummary[] }),
    user ? getUserBillingContext(user.id) : Promise.resolve(null),
    user ? getMonthlyDmUsage(user.id) : Promise.resolve(0),
  ]);

  const accounts = (accountRowsResult.data ?? []) as SettingsAccountSummary[];
  const accountIds = accounts.map((row) => row.id);

  const [{ data: ruleRows }, { data: flowRows }] =
    accountIds.length > 0
      ? await Promise.all([
          supabase
            .from("automation_rules")
            .select("id, is_active")
            .in("instagram_account_id", accountIds),
          supabase
            .from("dm_flows")
            .select("id, is_active")
            .in("instagram_account_id", accountIds),
        ])
      : [{ data: [] as { id: string; is_active: boolean }[] }, { data: [] as { id: string; is_active: boolean }[] }];

  const ruleCount = ruleRows?.length ?? 0;
  const activeRuleCount = (ruleRows ?? []).filter((r) => r.is_active).length;
  const flowCount = flowRows?.length ?? 0;
  const activeFlowCount = (flowRows ?? []).filter((f) => f.is_active).length;

  const profile = profileResult.data;
  const email = user?.email ?? "";
  const displayName = profile?.display_name?.trim() || email.split("@")[0] || "Account";
  const currentPlan = billing?.currentPlan ?? null;
  const subscription = billing?.subscription ?? null;
  const authProvider = resolveAuthProvider(user);

  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <div className="flex flex-col gap-6">
        <SettingsHero />

        {isBillingEnabled && billingStatus && (
          <BillingStatusBanner
            status={billingStatus}
            synced={Boolean(checkoutSyncResult?.synced)}
            syncError={checkoutSyncResult?.error ?? null}
          />
        )}

        <AccountIdentityCard
          email={email}
          displayName={displayName}
          username={profile?.username ?? null}
          avatarUrl={profile?.avatar_url ?? null}
          isPublished={Boolean(profile?.is_published)}
          planName={isBillingEnabled ? (currentPlan?.name ?? "Free") : null}
          memberSince={user?.created_at ?? null}
          accountCount={accounts.length}
          activeAutomationCount={activeRuleCount + activeFlowCount}
          monthlyDmCount={monthlyDmCount}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isBillingEnabled && (
            <div className="flex flex-col lg:col-span-7 [&>*]:flex-1">
              <PlanUsageCard
                plan={currentPlan}
                subscription={subscription}
                accountCount={accounts.length}
                ruleCount={ruleCount}
                activeRuleCount={activeRuleCount}
                flowCount={flowCount}
                activeFlowCount={activeFlowCount}
                monthlyDmCount={monthlyDmCount}
              />
            </div>
          )}
          <div
            className={`flex flex-col [&>*]:flex-1 ${
              isBillingEnabled ? "lg:col-span-5" : "lg:col-span-12"
            }`}
          >
            <ConnectedAccountsCard
              accounts={accounts}
              maxAccounts={currentPlan?.limits?.max_accounts ?? null}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col lg:col-span-7 [&>*]:flex-1">
            <SecuritySessionCard
              email={email}
              authProviderLabel={authProvider.label}
              hasPasswordAuth={authProvider.hasPassword}
              lastSignInAt={user?.last_sign_in_at ?? null}
              signOutAction={signOut}
            />
          </div>
          <div className="flex flex-col lg:col-span-5 [&>*]:flex-1">
            <DangerZoneCard />
          </div>
        </div>
      </div>
    </div>
  );
}
