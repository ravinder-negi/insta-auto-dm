"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, ArrowRightIcon, SearchIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { assignUserPlan } from "@/features/admin/plans/actions";
import type { AdminUserSummary, PlanUsageCount } from "@/features/admin/plans/data";
import type { BillingCycle, Plan, SubscriptionStatus } from "@/types";

function formatJoinedDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminUsersClient({
  plans,
  users,
  planUsageById,
  allUsersCount,
  filteredUsersTotal,
  currentPage,
  pageSize,
  initialSearch,
  initialPlanFilter,
}: {
  plans: Plan[];
  users: AdminUserSummary[];
  planUsageById: Record<string, PlanUsageCount>;
  allUsersCount: number;
  filteredUsersTotal: number;
  currentPage: number;
  pageSize: number;
  initialSearch: string;
  initialPlanFilter: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [isNavigating, startTransition] = useTransition();
  const [pendingPlanFilter, setPendingPlanFilter] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const activePlanFilter =
    isNavigating && pendingPlanFilter !== null ? pendingPlanFilter : initialPlanFilter;

  const planById = new Map(plans.map((p) => [p.id, p]));
  const defaultFreePlan = plans.find((p) => p.slug === "free") ?? plans[0] ?? null;
  const totalPages = Math.max(1, Math.ceil(filteredUsersTotal / pageSize));

  function navigateUsers(
    nextPage: number,
    nextSearch: string,
    nextPlanId: string = initialPlanFilter
  ) {
    const params = new URLSearchParams();
    if (nextPage > 1) params.set("page", String(nextPage));
    if (nextSearch.trim()) params.set("q", nextSearch.trim());
    if (nextPlanId) params.set("plan", nextPlanId);
    setPendingPlanFilter(nextPlanId);
    if (nextSearch !== search) setSearch(nextSearch);
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/dashboard/admin/users?${qs}` : "/dashboard/admin/users");
    });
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
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-lg font-extrabold">Users &amp; Subscriptions</h2>
          <p className="m-0 mt-0.5 text-xs text-[var(--muted)]">
            Search users, filter by effective plan, and manage billing cycles or overrides.
          </p>
        </div>
        {isNavigating && (
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <Spinner className="h-3.5 w-3.5 border-[var(--muted)]/30 border-t-[var(--primary)]" />
            Updating list…
          </span>
        )}
      </div>

      {/* Plan filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isNavigating}
          onClick={() => navigateUsers(1, search, "")}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-wait ${activePlanFilter === ""
            ? "bg-[var(--ink)] text-white"
            : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
        >
          {isNavigating && activePlanFilter === "" && (
            <Spinner className="h-3 w-3 border-white/30 border-t-white" />
          )}
          All plans ({allUsersCount})
        </button>
        {plans.map((p) => {
          const count = planUsageById[p.id]?.activeUsers ?? 0;
          const selected = activePlanFilter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              disabled={isNavigating}
              onClick={() => navigateUsers(1, search, p.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-wait ${selected
                ? "bg-[var(--primary)] text-white"
                : "border border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
            >
              {isNavigating && selected && (
                <Spinner className="h-3 w-3 border-white/30 border-t-white" />
              )}
              <span>{p.name}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${selected ? "bg-white/20 text-white" : "bg-[var(--bg)] text-[var(--ink)]"
                  }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          navigateUsers(1, search, activePlanFilter);
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative min-w-[260px] max-w-sm flex-1">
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
          disabled={isNavigating}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-4 text-xs font-bold hover:border-[var(--ink)] disabled:opacity-60"
        >
          Search
        </button>
        {(initialSearch || initialPlanFilter) && (
          <button
            type="button"
            disabled={isNavigating}
            onClick={() => {
              setSearch("");
              navigateUsers(1, "", "");
            }}
            className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-60"
          >
            Clear filters
          </button>
        )}
      </form>

      <div
        aria-busy={isNavigating}
        className={`relative overflow-x-auto transition-opacity ${isNavigating ? "pointer-events-none opacity-55" : ""
          }`}
      >
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--line)] text-[11px] font-bold text-[var(--muted)] uppercase">
              <th className="py-2 pr-3">User</th>
              <th className="py-2 pr-3">Joined</th>
              <th className="py-2 pr-3">Current Plan</th>
              <th className="py-2 pr-3">Cycle</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Assign Plan</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-xs text-[var(--muted)]">
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((user) => {
                const sub = user.subscription;
                const currentPlanId = sub?.plan_id ?? defaultFreePlan?.id ?? "";
                const currentCycle: BillingCycle = sub?.billing_cycle ?? "monthly";
                const currentStatus: SubscriptionStatus = sub?.status ?? "active";
                const isEntitled = currentStatus === "active" || currentStatus === "trialing";
                const assignedPlanName = planById.get(currentPlanId)?.name ?? "Free";
                const effectiveFreeName = defaultFreePlan?.name ?? "Free";
                const showEffectiveFallback = Boolean(
                  sub && !isEntitled && currentPlanId !== defaultFreePlan?.id
                );
                const isSaving = savingUserId === user.id;

                return (
                  <tr key={user.id} className="border-b border-[var(--line)] last:border-b-0">
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-[var(--ink)]">
                        {user.display_name || "Creator"}
                      </span>
                      <span className="ml-2 text-xs text-[var(--muted)]">{user.email}</span>
                    </td>
                    <td
                      className="py-2 pr-3 text-xs whitespace-nowrap text-[var(--muted)]"
                      title={user.joined_at ? new Date(user.joined_at).toLocaleString() : undefined}
                    >
                      {formatJoinedDate(user.joined_at)}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold">{assignedPlanName}</span>
                        {isSaving && (
                          <Spinner className="h-3 w-3 border-[var(--muted)]/30 border-t-[var(--primary)]" />
                        )}
                        {showEffectiveFallback && (
                          <span
                            title="Subscription is not active or trialing, so this user currently receives Free limits."
                            className="rounded-full bg-[var(--neutral-tint)] px-2 py-0.5 text-[10px] font-bold text-[var(--neutral-text)]"
                          >
                            Effective: {effectiveFreeName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <Select
                        disabled={isSaving}
                        value={currentCycle}
                        onValueChange={(next) =>
                          handleAssignPlan(
                            user.id,
                            currentPlanId,
                            next as BillingCycle,
                            currentStatus
                          )
                        }
                      >
                        <SelectTrigger
                          aria-label={`Billing cycle for ${user.email}`}
                          className="w-auto min-w-[100px] rounded-xl border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize focus:border-[var(--primary)] focus:ring-0 disabled:opacity-60 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Monthly</SelectItem>
                          <SelectItem value="yearly">Yearly</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="py-3 pr-4">
                      <Select
                        disabled={isSaving}
                        value={currentStatus}
                        onValueChange={(next) =>
                          handleAssignPlan(
                            user.id,
                            currentPlanId,
                            currentCycle,
                            next as SubscriptionStatus
                          )
                        }
                      >
                        <SelectTrigger
                          aria-label={`Status for ${user.email}`}
                          className="w-auto min-w-[110px] rounded-xl border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-semibold capitalize focus:border-[var(--primary)] focus:ring-0 disabled:opacity-60 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="trialing">Trialing</SelectItem>
                          <SelectItem value="past_due">Past due</SelectItem>
                          <SelectItem value="canceled">Canceled</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="py-3">
                      <Select
                        disabled={isSaving}
                        value={currentPlanId}
                        onValueChange={(next) =>
                          handleAssignPlan(
                            user.id,
                            next,
                            currentCycle,
                            currentStatus
                          )
                        }
                      >
                        <SelectTrigger
                          aria-label={`Plan for ${user.email}`}
                          className="w-auto min-w-[130px] rounded-xl border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold focus:border-[var(--primary)] focus:ring-0 disabled:opacity-60 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {plans.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.is_active ? p.name : `${p.name} (Archived)`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
          {filteredUsersTotal === 0
            ? "0 users"
            : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(
              currentPage * pageSize,
              filteredUsersTotal
            )} of ${filteredUsersTotal} users`}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1 || isNavigating}
            onClick={() => navigateUsers(currentPage - 1, initialSearch, initialPlanFilter)}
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
            disabled={currentPage >= totalPages || isNavigating}
            onClick={() => navigateUsers(currentPage + 1, initialSearch, initialPlanFilter)}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--line)] bg-white px-3.5 text-xs font-bold text-[var(--ink)] hover:border-[var(--ink)] disabled:pointer-events-none disabled:opacity-40"
          >
            Next
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
