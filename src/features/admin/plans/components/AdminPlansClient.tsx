"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckIcon, PencilIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { useToast } from "@/components/ui/Toast";
import { deletePlan, togglePlanStatus } from "../actions";
import type { PlanUsageCount } from "../data";
import type { Plan } from "@/types";

function formatLimit(value: number | null | undefined) {
  return value === null || value === undefined ? "Unlimited" : value.toLocaleString();
}

function formatMoney(cents: number, currency: string) {
  const symbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const amount = cents / 100;
  return `${symbol}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

const SIDEBAR_ACCESS_LABELS: { key: keyof Plan["limits"]; label: string }[] = [
  { key: "allow_accounts", label: "Accounts" },
  { key: "allow_rules", label: "AutoDMs" },
  { key: "allow_flows", label: "DM Flows" },
  { key: "allow_broadcasts", label: "Broadcasts" },
  { key: "allow_posts", label: "Posts" },
  { key: "allow_profile", label: "Profile" },
  { key: "allow_links", label: "Links" },
  { key: "allow_socials", label: "Socials" },
  { key: "allow_lead_magnets", label: "Lead magnets" },
  { key: "allow_products", label: "Products" },
  { key: "allow_theme", label: "Design" },
];

export function AdminPlansClient({
  plans,
  planUsageById,
}: {
  plans: Plan[];
  planUsageById: Record<string, PlanUsageCount>;
}) {
  const toast = useToast();
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  async function handleToggleActive(plan: Plan) {
    setBusyPlanId(plan.id);
    const res = await togglePlanStatus(plan.id, !plan.is_active);
    setBusyPlanId(null);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    toast.success(plan.is_active ? `${plan.name} archived.` : `${plan.name} activated.`);
  }

  async function handleDelete(plan: Plan) {
    setBusyPlanId(plan.id);
    const res = await deletePlan(plan.id);
    setBusyPlanId(null);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    toast.success(`${plan.name} deleted.`);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white px-6 py-4">
        <div>
          <h2 className="m-0 text-lg font-extrabold">Plans &amp; Billing Tiers</h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
            Create, edit, and archive subscription plans, feature gates, and quotas.
          </p>
        </div>
        <Link
          href="/dashboard/admin/plans/new"
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-white transition-all hover:brightness-110"
        >
          <PlusIcon className="h-4 w-4" />
          New plan
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {plans.map((plan) => {
          const usage = planUsageById[plan.id] ?? {
            activeUsers: 0,
            trialingUsers: 0,
            subRows: 0,
          };
          const busy = busyPlanId === plan.id;
          const isDefaultFree = plan.slug === "free";

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between gap-5 rounded-[28px] border-[1.5px] bg-white p-6 ${plan.is_active
                ? plan.is_popular
                  ? "border-[var(--primary)]"
                  : "border-[var(--line)]"
                : "border-dashed border-[var(--line)] opacity-70"
                }`}
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="m-0 text-xl font-extrabold">{plan.name}</h3>
                      {plan.is_popular && (
                        <span className="rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Popular
                        </span>
                      )}
                      {!plan.is_active && (
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-600">
                          Archived
                        </span>
                      )}
                    </div>
                    <p className="m-0 mt-0.5 font-mono text-xs text-[var(--muted)]">
                      /{plan.slug} · order {plan.sort_order}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/admin/users?plan=${plan.id}`}
                    title={`View ${plan.name} users`}
                    className="rounded-full bg-[var(--tint)] px-3 py-1 text-xs font-bold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
                  >
                    {usage.activeUsers.toLocaleString()}{" "}
                    {usage.activeUsers === 1 ? "user" : "users"}
                  </Link>
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="font-display text-3xl font-extrabold">
                    {formatMoney(plan.monthly_price_cents, plan.currency)}
                  </span>
                  <span className="text-xs text-[var(--muted)]">/mo</span>
                  <span className="text-xs text-[var(--muted)]">
                    · {formatMoney(plan.yearly_price_cents, plan.currency)}/mo yearly
                  </span>
                </div>

                <p className="m-0 text-sm text-[var(--muted)]">{plan.tagline}</p>

                {/* Limits summary */}
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--bg)] p-3 text-xs">
                  <div>
                    <span className="text-[var(--muted)]">Accounts: </span>
                    <strong>{formatLimit(plan.limits?.max_accounts)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)]">Rules: </span>
                    <strong>{formatLimit(plan.limits?.max_rules)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)]">DMs/mo: </span>
                    <strong>{formatLimit(plan.limits?.max_monthly_dms)}</strong>
                  </div>
                  <div>
                    <span className="text-[var(--muted)]">Flows: </span>
                    <strong>{formatLimit(plan.limits?.max_flows)}</strong>
                  </div>
                </div>

                {/* Sidebar section access summary */}
                <div className="flex flex-wrap gap-1.5">
                  {SIDEBAR_ACCESS_LABELS.map((item) => {
                    const enabled = Boolean(plan.limits?.[item.key]);
                    return (
                      <span
                        key={item.key}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${enabled
                          ? "bg-[var(--success-tint)] text-[var(--success-text)]"
                          : "bg-zinc-100 text-zinc-400 line-through"
                          }`}
                      >
                        {item.label}
                      </span>
                    );
                  })}
                </div>

                {/* Feature bullets */}
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {(plan.features ?? []).map((feature) => (
                    <li key={feature} className="flex items-center gap-2 text-xs text-[var(--ink)]">
                      <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
                <Link
                  href={`/dashboard/admin/plans/${plan.id}`}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold hover:border-[var(--ink)] ${busy ? "pointer-events-none opacity-60" : ""
                    }`}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  Edit
                </Link>
                {plan.is_active ? (
                  !isDefaultFree && (
                    <ConfirmAction
                      title={`Archive ${plan.name}?`}
                      description="It will be hidden from new signups, while existing subscribers keep their plan."
                      confirmLabel="Archive"
                      action={() => handleToggleActive(plan)}
                      trigger={
                        <button
                          type="button"
                          disabled={busy}
                          className="inline-flex min-h-9 items-center rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold hover:border-[var(--ink)]"
                        >
                          Archive
                        </button>
                      }
                    />
                  )
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleActive(plan)}
                    className="inline-flex min-h-9 items-center rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold hover:border-[var(--ink)]"
                  >
                    Activate
                  </button>
                )}
                {usage.subRows === 0 && !isDefaultFree && (
                  <ConfirmAction
                    title={`Delete ${plan.name}?`}
                    description="This will permanently delete this plan. This cannot be undone."
                    confirmLabel="Delete"
                    className="ml-auto"
                    action={() => handleDelete(plan)}
                    trigger={
                      <button
                        type="button"
                        disabled={busy}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--danger-border)] bg-[var(--danger-tint)] px-3 text-xs font-bold text-[var(--danger-deep)] hover:brightness-95"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    }
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
