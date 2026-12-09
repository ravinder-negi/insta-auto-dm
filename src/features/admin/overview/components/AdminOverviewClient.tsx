import Link from "next/link";
import {
  ArrowRightIcon,
  BoltIcon,
  InstagramIcon,
  LayersIcon,
  MailIcon,
  ReceiptIcon,
  SendIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/icons";

export interface OverviewPlanSummary {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  isPopular: boolean;
  activeUsers: number;
  trialingUsers: number;
}

export interface OverviewRecentMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  created_at: string;
}

export interface AdminOverviewProps {
  stats: {
    totalUsers: number;
    paidUsers: number;
    totalPlans: number;
    activePlans: number;
    connectedAccounts: number;
    activeAccounts: number;
    activeRules: number;
    activeFlows: number;
    sentDms: number;
    contactMessages: number;
  };
  planBreakdown: OverviewPlanSummary[];
  recentMessages: OverviewRecentMessage[];
  adminCount: number;
  currentAdminEmail: string;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function AdminOverviewClient({
  stats,
  planBreakdown,
  recentMessages,
  adminCount,
  currentAdminEmail,
}: AdminOverviewProps) {
  const kpiCards = [
    {
      label: "Total users",
      value: stats.totalUsers.toLocaleString(),
      sub: `${stats.paidUsers.toLocaleString()} on paid plans`,
      href: "/dashboard/admin/users",
      icon: UsersIcon,
    },
    {
      label: "Connected IG accounts",
      value: stats.connectedAccounts.toLocaleString(),
      sub: `${stats.activeAccounts.toLocaleString()} active`,
      href: "/dashboard/admin/users",
      icon: InstagramIcon,
    },
    {
      label: "Active automations",
      value: (stats.activeRules + stats.activeFlows).toLocaleString(),
      sub: `${stats.activeRules} rules · ${stats.activeFlows} flows`,
      href: "/dashboard/admin/plans",
      icon: BoltIcon,
    },
    {
      label: "DMs delivered",
      value: stats.sentDms.toLocaleString(),
      sub: "Automation executions sent",
      href: "/dashboard/admin/plans",
      icon: SendIcon,
    },
  ];

  const managementAreas = [
    {
      title: "Users & Access",
      description: "Search accounts, inspect subscription status, and assign plans or billing cycles.",
      href: "/dashboard/admin/users",
      badge: `${stats.totalUsers.toLocaleString()} users`,
      icon: UsersIcon,
    },
    {
      title: "Plans & Billing",
      description: "Configure pricing tiers, feature gates, monthly DM quotas, and Stripe/provider IDs.",
      href: "/dashboard/admin/plans",
      badge: `${stats.activePlans}/${stats.totalPlans} active`,
      icon: ReceiptIcon,
    },
    {
      title: "Contact Inbox",
      description: "Review and triage inquiries submitted from the public contact page.",
      href: "/dashboard/admin/messages",
      badge: `${stats.contactMessages.toLocaleString()} messages`,
      icon: MailIcon,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Top KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group flex flex-col justify-between gap-3 rounded-[24px] border-[1.5px] border-[var(--line)] bg-white p-5 transition-colors hover:border-[var(--primary)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-[var(--muted)] uppercase">
                  {card.label}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tint)] text-[var(--primary)]">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div>
                <p className="font-display m-0 text-3xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
                  {card.value}
                </p>
                <p className="m-0 mt-1 text-xs text-[var(--muted)]">{card.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* App Management Modules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {managementAreas.map((area) => {
          const Icon = area.icon;
          return (
            <Link
              key={area.title}
              href={area.href}
              className="group flex items-start justify-between gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6 transition-all hover:border-[var(--primary)]"
            >
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint)] text-[var(--primary)]">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="m-0 text-base font-extrabold text-[var(--ink)]">
                      {area.title}
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                      {area.badge}
                    </span>
                  </div>
                  <p className="m-0 text-sm text-[var(--muted)]">{area.description}</p>
                </div>
              </div>
              <ArrowRightIcon className="mt-1 h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--primary)]" />
            </Link>
          );
        })}
      </div>

      {/* Bottom 3-column detail: Plan distribution + Recent messages + Admin Access */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LayersIcon className="h-4 w-4 text-[var(--primary)]" />
              <h2 className="m-0 text-base font-extrabold">Users by plan</h2>
            </div>
            <Link
              href="/dashboard/admin/plans"
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              Manage plans
            </Link>
          </div>

          {planBreakdown.length === 0 ? (
            <p className="m-0 text-sm text-[var(--muted)]">No plans configured yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {planBreakdown.map((plan) => {
                const pct =
                  stats.totalUsers > 0
                    ? Math.round((plan.activeUsers / stats.totalUsers) * 100)
                    : 0;
                return (
                  <Link
                    key={plan.id}
                    href={`/dashboard/admin/users?plan=${plan.id}`}
                    className="flex flex-col gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 transition-colors hover:border-[var(--primary)]"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--ink)]">{plan.name}</span>
                        {plan.isPopular && (
                          <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold text-white">
                            Popular
                          </span>
                        )}
                        {!plan.isActive && (
                          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                            Archived
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-[var(--muted)]">
                        {plan.activeUsers.toLocaleString()} users ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-[var(--primary)]"
                        style={{ width: `${Math.min(100, Math.max(pct, plan.activeUsers > 0 ? 4 : 0))}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MailIcon className="h-4 w-4 text-[var(--primary)]" />
              <h2 className="m-0 text-base font-extrabold">Recent contact messages</h2>
            </div>
            <Link
              href="/dashboard/admin/messages"
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              View inbox
            </Link>
          </div>

          {recentMessages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line)] p-6 text-center">
              <p className="m-0 text-sm font-semibold text-[var(--ink)]">Inbox is empty</p>
              <p className="m-0 mt-1 text-xs text-[var(--muted)]">
                Submissions from the public contact form will appear here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {recentMessages.map((msg) => (
                <Link
                  key={msg.id}
                  href="/dashboard/admin/messages"
                  className="flex flex-col gap-1 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 transition-colors hover:border-[var(--primary)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-[var(--ink)]">
                      {msg.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-[var(--muted)]">
                      {formatDate(msg.created_at)}
                    </span>
                  </div>
                  <span className="truncate text-xs text-[var(--muted)]">{msg.email}</span>
                  <p className="m-0 mt-0.5 line-clamp-2 text-xs text-[var(--ink)]">
                    {msg.message}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Admin Access Info */}
        <div className="flex flex-col justify-between gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--tint)] text-[var(--primary)]">
                <ShieldIcon className="h-4 w-4" />
              </span>
              <h2 className="m-0 text-base font-extrabold">Admin Access</h2>
            </div>
            <p className="m-0 text-xs leading-relaxed text-[var(--muted)]">
              Admin access is strictly allowlisted for security and can only be granted or revoked at the system level.
            </p>

            <div className="flex flex-col gap-2 rounded-2xl bg-[var(--bg)] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Allowlisted admins</span>
                <strong>{adminCount}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--muted)]">Signed in as</span>
                <strong className="truncate">{currentAdminEmail}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
