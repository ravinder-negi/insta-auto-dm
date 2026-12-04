"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRightIcon, CheckIcon, CloseIcon, SparkleIcon } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import type { BillingCycle, Plan } from "@/types";

function formatPrice(cents: number, currency: string) {
  const symbol = currency.toUpperCase() === "INR" ? "₹" : "$";
  const amount = cents / 100;
  return `${symbol}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

function getYearlyDiscountLabel(plans: Plan[]): string | null {
  const discounts = plans
    .filter((p) => p.monthly_price_cents > 0 && p.yearly_price_cents < p.monthly_price_cents)
    .map((p) =>
      Math.round(((p.monthly_price_cents - p.yearly_price_cents) / p.monthly_price_cents) * 100)
    )
    .filter((pct) => pct > 0);

  if (discounts.length === 0) return null;
  const minPct = Math.min(...discounts);
  const maxPct = Math.max(...discounts);
  return minPct === maxPct ? `Save ${maxPct}%` : `Save up to ${maxPct}%`;
}

function getPlansGridClass(count: number): string {
  if (count <= 1) return "mx-auto grid w-full max-w-md grid-cols-1 gap-4";
  if (count === 2) return "grid grid-cols-1 gap-4 md:grid-cols-2";
  if (count === 4) return "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";
  return "grid grid-cols-1 gap-4 md:grid-cols-3";
}

function getModalMaxWidthClass(count: number): string {
  if (count <= 1) return "max-w-lg";
  if (count === 2) return "max-w-3xl";
  if (count === 3) return "max-w-5xl";
  return "max-w-6xl";
}

/** Plan comparison and upgrade modal rendered via portal. */
export function PlanModal({
  open,
  onClose,
  plans = [],
  currentPlanId = null,
}: {
  open: boolean;
  onClose: () => void;
  plans?: Plan[];
  currentPlanId?: string | null;
}) {
  const [billing, setBilling] = useState<BillingCycle>("yearly");
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const discountLabel = getYearlyDiscountLabel(plans);
  const gridClass = getPlansGridClass(plans.length);
  const modalMaxWidthClass = getModalMaxWidthClass(plans.length);
  const isDense = plans.length >= 4;

  function handleSelectPlan(plan: Plan) {
    if (currentPlanId === plan.id) return;
    const cycleLabel = billing === "yearly" ? "Yearly" : "Monthly";
    toast.info(`${plan.name} (${cycleLabel}) selected — checkout is coming soon.`);
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close plan modal"
        onClick={onClose}
        className="absolute inset-0 bg-[rgba(21,19,28,0.5)] backdrop-blur-[3px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-modal-title"
        className={`animate-fade-in-up relative flex max-h-[90dvh] w-full ${modalMaxWidthClass} flex-col overflow-hidden rounded-[30px] border border-[var(--line)] bg-white shadow-[0_50px_90px_-30px_rgba(21,19,28,0.7)] dark:border-white/10 dark:bg-zinc-900`}
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--line)]/60 px-6 pt-6 pb-4 sm:px-7 sm:pt-7 dark:border-white/10">
          <div className="flex flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--tint)] px-3 py-1 text-xs font-bold text-[var(--primary)] dark:bg-indigo-500/15 dark:text-indigo-300">
              <SparkleIcon className="h-3.5 w-3.5" />
              Plans &amp; Pricing
            </span>
            <h2
              id="plan-modal-title"
              className="font-display m-0 text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em] sm:text-[30px]"
            >
              Choose your DMLink plan
            </h2>
            <p className="m-0 text-sm text-[var(--muted)] dark:text-zinc-400">
              Start free and upgrade anytime as your Instagram automation grows.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)] dark:border-white/15 dark:text-zinc-400 dark:hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="thin-scrollbar flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">

        {/* Billing cycle toggle */}
        <div className="flex items-center justify-center">
          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] p-1 dark:border-white/10 dark:bg-zinc-800/80"
          >
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
              className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                billing === "monthly"
                  ? "bg-white text-[var(--ink)] shadow-sm dark:bg-zinc-900 dark:text-white"
                  : "text-[var(--muted)] hover:text-[var(--ink)] dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling("yearly")}
              aria-pressed={billing === "yearly"}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                billing === "yearly"
                  ? "bg-white text-[var(--ink)] shadow-sm dark:bg-zinc-900 dark:text-white"
                  : "text-[var(--muted)] hover:text-[var(--ink)] dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              Yearly
              {discountLabel && (
                <span className="rounded-full bg-[var(--success-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--success-text)]">
                  {discountLabel}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tiers grid */}
        <div className={gridClass}>
          {plans.map((plan) => {
            const priceCents =
              billing === "yearly" ? plan.yearly_price_cents : plan.monthly_price_cents;
            const isPopular = Boolean(plan.is_popular);
            const isCurrent = currentPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between gap-5 rounded-[24px] border-[1.5px] p-5 transition-colors ${
                  isPopular
                    ? "border-[var(--primary)] bg-[var(--tint-faint)] dark:border-indigo-500 dark:bg-indigo-500/10"
                    : "border-[var(--line)] bg-white dark:border-white/10 dark:bg-zinc-900/60"
                }`}
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="m-0 min-w-0 truncate text-lg font-extrabold tracking-[-0.02em]">
                      {plan.name}
                    </h3>
                    {(isPopular || isCurrent) && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {isPopular && (
                          <span className="rounded-full bg-[var(--primary)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            Popular
                          </span>
                        )}
                        {isCurrent && (
                          <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)] dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-300">
                            Active
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-display whitespace-nowrap text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
                      {formatPrice(priceCents, plan.currency)}
                    </span>
                    <span className="whitespace-nowrap text-sm font-medium text-[var(--muted)] dark:text-zinc-400">
                      / mo
                    </span>
                    {billing === "yearly" && priceCents > 0 && (
                      <span className="whitespace-nowrap text-xs text-[var(--muted)] dark:text-zinc-400">
                        billed yearly
                      </span>
                    )}
                  </div>

                  <p className="m-0 text-sm leading-snug text-[var(--muted)] dark:text-zinc-400">
                    {plan.tagline}
                  </p>

                  <ul
                    className={`m-0 flex list-none flex-col p-0 pt-1 ${
                      isDense ? "gap-2 text-[13px]" : "gap-2.5 text-sm"
                    }`}
                  >
                    {(plan.features ?? []).map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            isPopular
                              ? "bg-[var(--primary)] text-white"
                              : "bg-[var(--tint)] text-[var(--primary)] dark:bg-indigo-500/20 dark:text-indigo-300"
                          }`}
                        >
                          <CheckIcon className="h-2.5 w-2.5" />
                        </span>
                        <span className="text-[var(--ink)] dark:text-zinc-200">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handleSelectPlan(plan)}
                  className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition-all ${
                    isCurrent
                      ? "cursor-default border border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-400"
                      : isPopular
                        ? "bg-[var(--primary)] text-white shadow-md shadow-indigo-500/25 hover:brightness-110"
                        : "border-[1.5px] border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--bg)] dark:border-white/15 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
                  }`}
                >
                  {isCurrent ? "Current plan" : `Upgrade to ${plan.name}`}
                  {!isCurrent && <ArrowRightIcon className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)] dark:border-white/10 dark:text-zinc-400">
          <span>All plans include Meta-approved Instagram Graph API integration.</span>
        </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
