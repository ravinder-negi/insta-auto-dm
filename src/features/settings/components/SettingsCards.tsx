import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { BillingPortalButton } from "@/components/billing/BillingPortalButton";
import { ManagePlanButton } from "@/components/billing/ManagePlanButton";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { DeleteAccountButton } from "./DeleteAccountButton";
import {
  AlertIcon,
  ArrowRightIcon,
  BoltIcon,
  CalendarIcon,
  ExternalLinkIcon,
  InstagramIcon,
  LayersIcon,
  LockIcon,
  MailIcon,
  SendIcon,
  ShieldIcon,
  SparkleIcon,
  UserIcon,
} from "@/components/icons";
import { formatDate } from "@/lib/utils/format";
import { displayFont } from "@/lib/linkInBioTheme";
import type { Plan, Subscription } from "@/types";

export interface SettingsAccountSummary {
  id: string;
  username: string | null;
  instagram_user_id: string;
  is_active: boolean;
  token_status: "active" | "expired";
  created_at: string;
}

const cardClass =
  "rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6 sm:p-7";

const secondaryPillClass =
  "inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4.5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)] hover:bg-[var(--bg)]";

function formatPlanPrice(cents: number, currency: string) {
  if (cents === 0) return "Free";
  const symbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const amount = cents / 100;
  return `${symbol}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

const SUBSCRIPTION_STATUS_STYLES: Record<
  Subscription["status"],
  { label: string; bg: string; fg: string; dot: string }
> = {
  active: {
    label: "Active",
    bg: "var(--success-tint)",
    fg: "var(--success-text)",
    dot: "var(--success)",
  },
  trialing: {
    label: "Trialing",
    bg: "var(--tint)",
    fg: "var(--primary)",
    dot: "var(--primary)",
  },
  past_due: {
    label: "Past due",
    bg: "var(--danger-tint)",
    fg: "var(--danger-deep)",
    dot: "var(--danger)",
  },
  canceled: {
    label: "Canceled",
    bg: "var(--neutral-tint)",
    fg: "var(--neutral-text)",
    dot: "var(--neutral-dot)",
  },
};

export function SettingsHero() {
  return (
    <header className="relative overflow-hidden rounded-[32px] border border-[var(--line)] bg-white bg-[radial-gradient(#DDD6EC_1.2px,transparent_1.2px)] bg-[length:28px_28px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-20 h-72 w-72 rounded-full opacity-60 blur-[90px]"
        style={{ background: "var(--secondary-pale-border)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 h-80 w-80 rounded-full opacity-70 blur-[100px]"
        style={{ background: "var(--tint)" }}
      />

      <div className="relative flex flex-wrap items-center justify-between gap-6 p-7 sm:p-9">
        <div className="flex min-w-0 flex-1 basis-[340px] flex-col gap-2.5">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--line)] bg-white py-1 pr-3.5 pl-2.5 text-[11px] font-bold tracking-[0.1em] text-[var(--muted)] uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--success)]" />
            </span>
            Account &amp; Workspace
          </span>

          <h1
            className={`m-0 ${displayFont} text-[clamp(28px,3.2vw,38px)] leading-[1.08] font-extrabold tracking-[-0.03em] text-[var(--ink)]`}
          >
            Workspace <span className="text-[var(--accent)]">settings</span>
          </h1>

          <p className="m-0 max-w-[560px] text-[15px] text-[var(--muted)]">
            Manage your account identity, subscription quotas, connected Instagram
            accounts, and security preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/dashboard/profile" className={secondaryPillClass}>
            <UserIcon className="h-4 w-4 text-[var(--muted)]" />
            Creator profile
          </Link>
          <Link href="/dashboard/accounts" className={secondaryPillClass}>
            <InstagramIcon className="h-4 w-4 text-[var(--violet)]" />
            Manage accounts
          </Link>
        </div>
      </div>
    </header>
  );
}

export function AccountIdentityCard({
  email,
  displayName,
  username,
  avatarUrl,
  isPublished,
  planName,
  memberSince,
  accountCount,
  activeAutomationCount,
  monthlyDmCount,
}: {
  email: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  isPublished: boolean;
  planName: string | null;
  memberSince: string | null;
  accountCount: number;
  activeAutomationCount: number;
  monthlyDmCount: number;
}) {
  return (
    <section className={cardClass}>
      <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={displayName} src={avatarUrl} size="lg" ring className="h-14 w-14 text-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 truncate text-lg font-extrabold tracking-[-0.015em] text-[var(--ink)]">
                {displayName}
              </h2>
              {planName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                  <SparkleIcon className="h-3 w-3" />
                  {planName}
                </span>
              )}
              {username &&
                (isPublished ? (
                  <Link
                    href={`/${username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--muted)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)]"
                  >
                    @{username}
                    <ExternalLinkIcon className="h-3 w-3" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--muted)]">
                    @{username}
                  </span>
                ))}
            </div>
            <p className="m-0 mt-0.5 truncate text-sm text-[var(--muted)]">{email}</p>
          </div>
        </div>

        <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:min-w-[540px]">
          <IdentityMetric
            label="Member since"
            value={memberSince ? formatDate(memberSince) : "—"}
          />
          <IdentityMetric
            label="Instagram"
            value={`${accountCount} ${accountCount === 1 ? "account" : "accounts"}`}
          />
          <IdentityMetric
            label="Active rules & flows"
            value={String(activeAutomationCount)}
          />
          <IdentityMetric
            label="DMs this month"
            value={monthlyDmCount.toLocaleString()}
          />
        </dl>
      </div>
    </section>
  );
}

function IdentityMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3">
      <dt className="text-[11px] font-bold tracking-[0.06em] text-[var(--muted-soft)] uppercase">
        {label}
      </dt>
      <dd className="m-0 mt-1 truncate text-[15px] font-extrabold tracking-tight text-[var(--ink)] tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export function PlanUsageCard({
  plan,
  subscription,
  accountCount,
  ruleCount,
  activeRuleCount,
  flowCount,
  activeFlowCount,
  monthlyDmCount,
}: {
  plan: Plan | null;
  subscription: Subscription | null;
  accountCount: number;
  ruleCount: number;
  activeRuleCount: number;
  flowCount: number;
  activeFlowCount: number;
  monthlyDmCount: number;
}) {
  const isEntitledSub =
    subscription?.status === "active" || subscription?.status === "trialing";
  const cycle = isEntitledSub ? subscription?.billing_cycle : null;
  const priceCents =
    plan == null
      ? 0
      : cycle === "yearly"
        ? plan.yearly_price_cents
        : plan.monthly_price_cents;
  const priceLabel = plan ? formatPlanPrice(priceCents, plan.currency) : "Free";
  const statusStyle = subscription ? SUBSCRIPTION_STATUS_STYLES[subscription.status] : null;

  const maxAccounts = plan?.limits?.max_accounts ?? null;
  const maxRules = plan?.limits?.max_rules ?? null;
  const maxFlows = plan?.limits?.max_flows ?? null;
  const maxMonthlyDms = plan?.limits?.max_monthly_dms ?? null;

  return (
    <section className={`${cardClass} flex flex-col justify-between gap-6`}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[11px] font-bold tracking-[0.1em] text-[var(--muted-soft)] uppercase">
              Subscription &amp; usage
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <h2 className="m-0 text-xl font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                {plan?.name ?? "Free"} plan
              </h2>
              <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--ink)] tabular-nums">
                {priceLabel}
                {priceCents > 0 ? "/mo" : ""}
              </span>
              {cycle && (
                <span className="rounded-full bg-[var(--tint2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--violet)] capitalize">
                  {cycle}
                </span>
              )}
              {statusStyle && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: statusStyle.dot }}
                  />
                  {statusStyle.label}
                </span>
              )}
            </div>
            {plan?.tagline && (
              <p className="m-0 mt-1.5 text-sm text-[var(--muted)]">{plan.tagline}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <BillingPortalButton subscription={subscription} />
            <ManagePlanButton />
          </div>
        </div>

        {subscription?.current_period_end && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2.5 text-xs font-medium text-[var(--muted)]">
            <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--muted-soft)]" />
            <span>
              {subscription.cancel_at_period_end
                ? `Plan cancels on ${formatDate(subscription.current_period_end)}`
                : `Current billing period renews on ${formatDate(subscription.current_period_end)}`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <QuotaMeter
            icon={<InstagramIcon className="h-4 w-4 text-[var(--violet)]" />}
            label="Instagram accounts"
            used={accountCount}
            limit={maxAccounts}
            hint={
              maxAccounts === null
                ? "Unlimited connected accounts"
                : accountCount >= maxAccounts
                  ? "Account limit reached"
                  : `${maxAccounts - accountCount} ${maxAccounts - accountCount === 1 ? "slot" : "slots"} remaining`
            }
          />
          <QuotaMeter
            icon={<SendIcon className="h-4 w-4 text-[var(--primary)]" />}
            label="Monthly DMs"
            used={monthlyDmCount}
            limit={maxMonthlyDms}
            hint={
              maxMonthlyDms === null
                ? "Unlimited monthly DMs"
                : monthlyDmCount >= maxMonthlyDms
                  ? "Monthly quota reached"
                  : `${(maxMonthlyDms - monthlyDmCount).toLocaleString()} remaining this month`
            }
          />
          <QuotaMeter
            icon={<BoltIcon className="h-4 w-4 text-[var(--warning)]" />}
            label="AutoDM rules"
            used={ruleCount}
            limit={maxRules}
            hint={
              maxRules === null
                ? `${activeRuleCount} active · Unlimited rules`
                : `${activeRuleCount} active · ${Math.max(0, maxRules - ruleCount)} remaining`
            }
          />
          <QuotaMeter
            icon={<LayersIcon className="h-4 w-4 text-[var(--success)]" />}
            label="DM flows"
            used={flowCount}
            limit={maxFlows}
            hint={
              maxFlows === null
                ? `${activeFlowCount} active · Unlimited flows`
                : `${activeFlowCount} active · ${Math.max(0, maxFlows - flowCount)} remaining`
            }
          />
        </div>
      </div>
    </section>
  );
}

function QuotaMeter({
  icon,
  label,
  used,
  limit,
  hint,
}: {
  icon: ReactNode;
  label: string;
  used: number;
  limit: number | null;
  hint: string;
}) {
  const isUnlimited = limit === null;
  const pct = !isUnlimited && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barColor =
    pct >= 100 ? "var(--danger)" : pct >= 80 ? "var(--warning)" : "var(--primary)";

  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-bold text-[var(--ink)]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] bg-white">
            {icon}
          </span>
          {label}
        </span>

        {isUnlimited ? (
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
              {used.toLocaleString()}
            </span>
            <span className="rounded-full bg-[var(--success-tint)] px-2 py-0.5 text-[10px] font-bold text-[var(--success-text)]">
              Unlimited
            </span>
          </div>
        ) : (
          <span className="text-sm font-extrabold text-[var(--ink)] tabular-nums">
            {used.toLocaleString()}
            <span className="font-semibold text-[var(--muted-soft)]">
              {" "}
              / {limit.toLocaleString()}
            </span>
          </span>
        )}
      </div>

      {!isUnlimited ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={limit}
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--neutral-tint)]"
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
      ) : (
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--success-tint)]">
          <div className="h-full w-full rounded-full bg-[var(--success)]/30" />
        </div>
      )}

      <p className="m-0 text-xs text-[var(--muted)]">{hint}</p>
    </div>
  );
}

export function ConnectedAccountsCard({
  accounts,
  maxAccounts,
}: {
  accounts: SettingsAccountSummary[];
  maxAccounts: number | null;
}) {
  const visibleAccounts = accounts.slice(0, 4);
  const extraCount = Math.max(0, accounts.length - visibleAccounts.length);

  return (
    <section className={`${cardClass} flex flex-col justify-between gap-5`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="m-0 text-[11px] font-bold tracking-[0.1em] text-[var(--muted-soft)] uppercase">
              Integrations
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <h2 className="m-0 text-xl font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                Instagram accounts
              </h2>
              <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)] tabular-nums">
                {accounts.length}
                {maxAccounts !== null ? ` / ${maxAccounts}` : ""}
              </span>
            </div>
            <p className="m-0 mt-1 text-sm text-[var(--muted)]">
              Accounts authorized to receive comments and send automated DMs.
            </p>
          </div>
        </div>

        {visibleAccounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--line)] bg-[var(--bg)] px-4 py-7 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--tint2)] text-[var(--violet)]">
              <InstagramIcon className="h-5 w-5" />
            </span>
            <p className="m-0 text-sm font-bold text-[var(--ink)]">
              No Instagram accounts connected
            </p>
            <p className="m-0 max-w-xs text-xs text-[var(--muted)]">
              Connect a creator or business account to start running AutoDMs and DM flows.
            </p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {visibleAccounts.map((account) => {
              const expired = account.token_status === "expired";
              const status = expired
                ? {
                    label: "Reconnect",
                    bg: "var(--danger-tint)",
                    fg: "var(--danger-deep)",
                    dot: "var(--danger)",
                  }
                : account.is_active
                  ? {
                      label: "Active",
                      bg: "var(--success-tint)",
                      fg: "var(--success-text)",
                      dot: "var(--success)",
                    }
                  : {
                      label: "Paused",
                      bg: "var(--warning-tint)",
                      fg: "var(--warning-text)",
                      dot: "var(--warning)",
                    };

              return (
                <li
                  key={account.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-white text-[var(--violet)]">
                      <InstagramIcon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-bold text-[var(--ink)]">
                        @{account.username ?? account.instagram_user_id}
                      </p>
                      <p className="m-0 text-xs text-[var(--muted)]">
                        Connected {formatDate(account.created_at)}
                      </p>
                    </div>
                  </div>

                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: status.bg, color: status.fg }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: status.dot }}
                    />
                    {status.label}
                  </span>
                </li>
              );
            })}
            {extraCount > 0 && (
              <li className="px-1 pt-0.5 text-xs font-semibold text-[var(--muted)]">
                +{extraCount} more connected {extraCount === 1 ? "account" : "accounts"}
              </li>
            )}
          </ul>
        )}
      </div>

      <Link
        href="/dashboard/accounts"
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)] hover:bg-[var(--bg)]"
      >
        <InstagramIcon className="h-4 w-4 text-[var(--violet)]" />
        Manage accounts &amp; permissions
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

export function SecuritySessionCard({
  email,
  authProviderLabel,
  hasPasswordAuth,
  lastSignInAt,
  signOutAction,
}: {
  email: string;
  authProviderLabel: string;
  hasPasswordAuth: boolean;
  lastSignInAt: string | null;
  signOutAction: () => Promise<void>;
}) {
  return (
    <section className={cardClass}>
      <div>
        <p className="m-0 text-[11px] font-bold tracking-[0.1em] text-[var(--muted-soft)] uppercase">
          Security
        </p>
        <h2 className="m-0 mt-1.5 text-xl font-extrabold tracking-[-0.02em] text-[var(--ink)]">
          Authentication &amp; session
        </h2>
        <p className="m-0 mt-1 text-sm text-[var(--muted)]">
          Manage your sign-in credentials and active session on this device.
        </p>
      </div>

      <div className="mt-5 divide-y divide-[var(--line)] border-t border-[var(--line)]">
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]">
              <MailIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="m-0 text-sm font-bold text-[var(--ink)]">Email address</p>
              <p className="m-0 truncate text-xs text-[var(--muted)]">{email}</p>
            </div>
          </div>
          <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-3 py-1 text-xs font-bold text-[var(--muted)]">
            {authProviderLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]">
              <LockIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="m-0 text-sm font-bold text-[var(--ink)]">Password</p>
              <p className="m-0 text-xs text-[var(--muted)]">
                {hasPasswordAuth
                  ? "Update the password used to sign in to your workspace."
                  : `Authentication is managed through ${authProviderLabel}.`}
              </p>
            </div>
          </div>
          {hasPasswordAuth && (
            <Link href="/reset-password" className={secondaryPillClass}>
              Change password
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--muted)]">
              <ShieldIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="m-0 text-sm font-bold text-[var(--ink)]">Current session</p>
              <p className="m-0 text-xs text-[var(--muted)]">
                Active on this browser
                {lastSignInAt ? ` · Last sign-in ${formatDate(lastSignInAt)}` : ""}
              </p>
            </div>
          </div>
          <SignOutButton signOutAction={signOutAction} variant="text" />
        </div>
      </div>
    </section>
  );
}

export function DangerZoneCard() {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-[28px] border-[1.5px] border-[var(--danger-border)] bg-[var(--danger-tint-faint)] p-6 sm:p-7">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--danger-border)] bg-white text-[var(--danger-strong)]">
            <AlertIcon className="h-4 w-4" />
          </span>
          <div>
            <p className="m-0 text-[11px] font-bold tracking-[0.1em] text-[var(--danger-strong)] uppercase">
              Danger zone
            </p>
            <h2 className="m-0 text-lg font-extrabold tracking-[-0.015em] text-[var(--danger-deep)]">
              Delete account
            </h2>
          </div>
        </div>

        <p className="m-0 text-sm leading-relaxed text-[var(--muted)]">
          Permanently remove your DMLink account and all associated workspace data.
          This action cannot be undone.
        </p>

        <ul className="m-0 list-disc space-y-1 rounded-2xl border border-[var(--danger-border)]/70 bg-white/80 py-3 pr-4 pl-8 text-xs text-[var(--muted)]">
          <li>Disconnects Instagram accounts and stops all automations</li>
          <li>Deletes AutoDMs, DM flows, links, products, and leads</li>
          <li>Removes your creator profile and uploaded files</li>
        </ul>
      </div>

      <DeleteAccountButton />
    </section>
  );
}
