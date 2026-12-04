"use client";

import { AlertIcon, LockIcon, SparkleIcon } from "@/components/icons";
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

/** Professional modal-body card shown when opening a create/edit modal is blocked
 *  by a plan limit or fails to load initial form data. */
export function PlanLimitModalCard({
  message,
  code,
  limitTitle = "Plan limit reached",
  onClose,
}: {
  message: string;
  code?: string;
  limitTitle?: string;
  onClose: () => void;
}) {
  const { openPlanModal } = useBilling();
  const isLimit = code === "PLAN_LIMIT_REACHED";

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-5 rounded-[30px] border bg-white px-6 py-10 text-center shadow-[0_24px_60px_-30px_rgba(21,19,28,0.22)] sm:px-10"
      style={{ borderColor: "var(--line)", color: "var(--ink)" }}
    >
      <span
        className="flex h-14 w-14 items-center justify-center rounded-2xl"
        style={
          isLimit
            ? { backgroundColor: "var(--tint)", color: "var(--primary)" }
            : { backgroundColor: "var(--danger-tint)", color: "var(--danger-strong)" }
        }
      >
        {isLimit ? <LockIcon className="h-6 w-6" /> : <AlertIcon className="h-6 w-6" />}
      </span>

      <div className="flex max-w-md flex-col items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase ${
            isLimit
              ? "bg-amber-100 text-amber-800"
              : "bg-[var(--danger-tint)] text-[var(--danger-deep)]"
          }`}
        >
          {isLimit ? "Upgrade required" : "Unable to load"}
        </span>
        <h3 className="m-0 text-xl font-extrabold tracking-tight sm:text-2xl">
          {isLimit ? limitTitle : "Something went wrong"}
        </h3>
        <p className="m-0 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
          {message}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center rounded-full border-[1.5px] bg-white px-5 text-sm font-bold transition-colors hover:border-[var(--ink)]"
          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
        >
          Close
        </button>
        {isLimit && (
          <button
            type="button"
            onClick={() => {
              onClose();
              openPlanModal();
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-6 text-sm font-bold text-white transition-all hover:brightness-110"
            style={{ backgroundColor: "var(--primary)" }}
          >
            <SparkleIcon className="h-4 w-4" />
            Upgrade plan
          </button>
        )}
      </div>
    </div>
  );
}
