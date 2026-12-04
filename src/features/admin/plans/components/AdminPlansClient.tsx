"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  TrashIcon,
} from "@/components/icons";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { useToast } from "@/components/ui/Toast";
import { AdminPlanFormModal } from "./AdminPlanFormModal";
import { assignUserPlan, deletePlan, togglePlanStatus } from "../actions";
import type { BillingCycle, Plan, Subscription, SubscriptionStatus } from "@/types";

export interface AdminUserSummary {
  id: string;
  email: string;
  display_name: string | null;
  subscription: Subscription | null;
}

function formatLimit(value: number | null | undefined) {
  return value === null || value === undefined ? "Unlimited" : value.toLocaleString();
}

export function AdminPlansClient({
  plans,
  users,
  subscriberCounts,
  initialTab,
  currentPage,
  pageSize,
  totalUsers,
  initialSearch,
}: {
  plans: Plan[];
  users: AdminUserSummary[];
  subscriberCounts: Record<string, number>;
  initialTab: "plans" | "subscribers";
  currentPage: number;
  pageSize: number;
  totalUsers: number;
  initialSearch: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"plans" | "subscribers">(initialTab);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const planById = new Map(plans.map((p) => [p.id, p]));
  const defaultFreePlan = plans.find((p) => p.slug === "free") ?? plans[0] ?? null;
  const totalPages = Math.max(1, Math.ceil(totalUsers / pageSize));

  function navigateSubscribers(nextPage: number, nextSearch: string) {
    const params = new URLSearchParams();
    params.set("tab", "subscribers");
    if (nextPage > 1) params.set("page", String(nextPage));
    if (nextSearch.trim()) params.set("q", nextSearch.trim());
    router.push(`/dashboard/admin/plans?${params.toString()}`);
  }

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

  async function handleAssignPlan(
    userId: string,
    planId: string,
    billingCycle: BillingCycle,
    status: SubscriptionStatus
  ) {
    setSavingUserId(userId);
    const res = await assignUserPlan({ userId, planId, billingCycle, status });
    setSavingUserId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const planName = planById.get(planId)?.name ?? "plan";
    toast.success(`Updated user to ${planName}.`);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[32px] border-[1.5px] border-[var(--line)] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-1.5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--tint)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
            <ShieldIcon className="h-3.5 w-3.5" />
            Admin Panel
          </span>
          <h1 className="font-display m-0 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
            Plans &amp; Billing
          </h1>
          <p className="m-0 text-sm text-[var(--muted)]">
            Create, edit, and archive subscription plans, feature limits, and user assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--bg)] p-1">
            <button
              type="button"
              onClick={() => setTab("plans")}
              className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                tab === "plans"
                  ? "bg-white text-[var(--ink)] shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Plans ({plans.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("subscribers")}
              className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                tab === "subscribers"
                  ? "bg-white text-[var(--ink)] shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Users ({totalUsers})
            </button>
          </div>

          {tab === "plans" && (
            <button
              type="button"
              onClick={() => {
                setEditingPlan(null);
                setModalOpen(true);
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-white transition-all hover:brightness-110"
            >
              <PlusIcon className="h-4 w-4" />
              New plan
            </button>
          )}
        </div>
      </div>

      {tab === "plans" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const subCount = subscriberCounts[plan.id] ?? 0;
            const busy = busyPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between gap-5 rounded-[28px] border-[1.5px] bg-white p-6 ${
                  plan.is_active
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
                        <h2 className="m-0 text-xl font-extrabold">{plan.name}</h2>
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
                    <span className="rounded-full bg-[var(--tint)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
                      {subCount} {subCount === 1 ? "sub" : "subs"}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-3xl font-extrabold">
                      ${(plan.monthly_price_cents / 100).toFixed(0)}
                    </span>
                    <span className="text-xs text-[var(--muted)]">/mo</span>
                    <span className="text-xs text-[var(--muted)]">
                      · ${(plan.yearly_price_cents / 100).toFixed(0)}/mo yearly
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
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditingPlan(plan);
                      setModalOpen(true);
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold hover:border-[var(--ink)]"
                  >
                    <PencilIcon className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  {plan.is_active ? (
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
                  {subCount === 0 && (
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
      ) : (
        <div className="flex flex-col gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateSubscribers(1, search);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative min-w-[260px] flex-1 max-w-sm">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search users by email or name..."
                className="w-full rounded-full border border-[var(--line)] py-2 pr-4 pl-10 text-sm outline-none focus:border-[var(--primary)]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-9 items-center rounded-full border border-[var(--line)] bg-white px-4 text-xs font-bold hover:border-[var(--ink)]"
            >
              Search
            </button>
            {initialSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  navigateSubscribers(1, "");
                }}
                className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)]"
              >
                Clear
              </button>
            )}
          </form>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-xs font-bold text-[var(--muted)] uppercase">
                  <th className="py-3 pr-4">User</th>
                  <th className="py-3 pr-4">Current Plan</th>
                  <th className="py-3 pr-4">Cycle</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Assign Plan</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[var(--muted)]">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                  const sub = user.subscription;
                  const currentPlanId = sub?.plan_id ?? defaultFreePlan?.id ?? "";
                  const currentCycle: BillingCycle = sub?.billing_cycle ?? "monthly";
                  const currentStatus: SubscriptionStatus = sub?.status ?? "active";
                  const isSaving = savingUserId === user.id;

                  return (
                    <tr key={user.id} className="border-b border-[var(--line)] last:border-b-0">
                      <td className="py-3 pr-4">
                        <p className="m-0 font-semibold">{user.display_name || "Creator"}</p>
                        <p className="m-0 text-xs text-[var(--muted)]">{user.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-semibold">
                        {planById.get(currentPlanId)?.name ?? "Free"}
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          aria-label={`Billing cycle for ${user.email}`}
                          disabled={isSaving}
                          value={currentCycle}
                          onChange={(e) =>
                            handleAssignPlan(
                              user.id,
                              currentPlanId,
                              e.target.value as BillingCycle,
                              currentStatus
                            )
                          }
                          className="rounded-xl border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize outline-none focus:border-[var(--primary)] disabled:opacity-60"
                        >
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          aria-label={`Status for ${user.email}`}
                          disabled={isSaving}
                          value={currentStatus}
                          onChange={(e) =>
                            handleAssignPlan(
                              user.id,
                              currentPlanId,
                              currentCycle,
                              e.target.value as SubscriptionStatus
                            )
                          }
                          className="rounded-xl border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize outline-none focus:border-[var(--primary)] disabled:opacity-60"
                        >
                          <option value="active">Active</option>
                          <option value="trialing">Trialing</option>
                          <option value="past_due">Past due</option>
                          <option value="canceled">Canceled</option>
                        </select>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Plan for ${user.email}`}
                          disabled={isSaving}
                          value={currentPlanId}
                          onChange={(e) =>
                            handleAssignPlan(
                              user.id,
                              e.target.value,
                              currentCycle,
                              currentStatus
                            )
                          }
                          className="rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold outline-none focus:border-[var(--primary)] disabled:opacity-60"
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.is_active ? p.name : `${p.name} (Archived)`}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)]">
            <span>
              {totalUsers === 0
                ? "0 users"
                : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(
                    currentPage * pageSize,
                    totalUsers
                  )} of ${totalUsers} users`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => navigateSubscribers(currentPage - 1, initialSearch)}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--ink)] disabled:pointer-events-none disabled:opacity-40"
              >
                <ArrowLeftIcon className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="px-2 font-semibold text-[var(--ink)]">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => navigateSubscribers(currentPage + 1, initialSearch)}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--ink)] disabled:pointer-events-none disabled:opacity-40"
              >
                Next
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminPlanFormModal
        open={modalOpen}
        plan={editingPlan}
        nextSortOrder={plans.length + 1}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
