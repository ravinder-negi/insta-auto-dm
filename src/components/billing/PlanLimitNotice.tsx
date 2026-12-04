"use client";

import { useBilling } from "./BillingProvider";

/** Shared inline error banner that adds a 1-click "Upgrade plan" CTA
 *  whenever an action fails due to `PLAN_LIMIT_REACHED`. */
export function PlanLimitNotice({
  error,
  code,
  className = "rounded-2xl border-[1.5px] border-[var(--danger-border)] bg-[var(--danger-tint-faint)] px-3.5 py-2.5 text-sm font-semibold text-[var(--danger-deep)]",
}: {
  error: string;
  code?: string;
  className?: string;
}) {
  const { openPlanModal } = useBilling();

  return (
    <div role="alert" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span>{error}</span>
        {code === "PLAN_LIMIT_REACHED" && (
          <button
            type="button"
            onClick={openPlanModal}
            className="inline-flex shrink-0 cursor-pointer items-center rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-bold text-white transition-all hover:brightness-110"
          >
            Upgrade plan
          </button>
        )}
      </div>
    </div>
  );
}
