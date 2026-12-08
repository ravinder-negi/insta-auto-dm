"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, CheckIcon, SparkleIcon } from "@/components/icons";
import { formatPlanPrice, getYearlyDiscountLabel } from "@/lib/plans/format";
import type { BillingCycle, Plan } from "@/types";
import { Reveal } from "../Reveal";
import { displayFont } from "./fonts";

function getPricingGridClass(count: number): string {
  if (count <= 1) return "mx-auto grid w-full max-w-md grid-cols-1 gap-6";
  if (count === 2) return "mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-2";
  if (count === 4) return "grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4";
  return "grid grid-cols-1 gap-6 lg:grid-cols-3";
}

export function HomePricing({ plans }: { plans: Plan[] }) {
  const [billing, setBilling] = useState<BillingCycle>("yearly");
  const discountLabel = getYearlyDiscountLabel(plans);
  const gridClass = getPricingGridClass(plans.length);

  if (plans.length === 0) return null;

  return (
    <section
      id="pricing"
      className="mx-auto flex max-w-[1920px] flex-col gap-12 px-6 py-20 sm:px-8 sm:py-[104px]"
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col items-start gap-3.5">
          <span className="text-sm font-bold tracking-[0.08em] text-[var(--violet)] uppercase">
            Pricing
          </span>
          <h2
            className={`${displayFont} m-0 max-w-[720px] text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] sm:text-[54px] sm:leading-[1.05]`}
          >
            Simple plans for every stage
          </h2>
          <p className="m-0 max-w-[560px] text-[var(--muted)]">
            Every plan includes automated DM triggers, link-in-bio tools, and
            real-time analytics. Upgrade or cancel anytime.
          </p>
        </div>

        <div
          role="group"
          aria-label="Billing cycle"
          className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-white p-1.5"
        >
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            aria-pressed={billing === "monthly"}
            className={`cursor-pointer rounded-full px-5 py-2 text-sm font-bold transition-colors ${
              billing === "monthly"
                ? "bg-[var(--ink)] text-white"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling("yearly")}
            aria-pressed={billing === "yearly"}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-sm font-bold transition-colors ${
              billing === "yearly"
                ? "bg-[var(--ink)] text-white"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Yearly
            {discountLabel && (
              <span className="rounded-full bg-[var(--success-tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--success-text)]">
                {discountLabel}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className={gridClass}>
        {plans.map((plan, index) => {
          const priceCents =
            billing === "yearly" ? plan.yearly_price_cents : plan.monthly_price_cents;
          const isPopular = Boolean(plan.is_popular);
          const isFree = plan.slug === "free" || priceCents === 0;

          return (
            <Reveal
              key={plan.id}
              delay={index * 60}
              className={`ha-lift flex flex-col justify-between gap-7 rounded-[32px] border-[1.5px] p-8 ${
                isPopular
                  ? "border-[var(--accent)] bg-[var(--tint-faint)]"
                  : "border-[var(--line)] bg-white"
              }`}
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-start justify-between gap-3">
                  <h3
                    className={`${displayFont} m-0 text-2xl font-extrabold tracking-[-0.02em]`}
                  >
                    {plan.name}
                  </h3>
                  {isPopular && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold text-white">
                      <SparkleIcon className="h-3 w-3" />
                      Popular
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span
                    className={`${displayFont} text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl`}
                  >
                    {formatPlanPrice(priceCents, plan.currency)}
                  </span>
                  <span className="text-sm font-medium text-[var(--muted)]">/ mo</span>
                  {billing === "yearly" && priceCents > 0 && (
                    <span className="text-xs font-medium text-[var(--muted)]">
                      billed yearly
                    </span>
                  )}
                </div>

                <p className="m-0 text-[15px] leading-snug text-[var(--muted)]">
                  {plan.tagline}
                </p>

                <ul className="m-0 flex list-none flex-col gap-3 border-t border-[var(--line)] pt-5 text-[15px]">
                  {(plan.features ?? []).map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          isPopular
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--tint)] text-[var(--accent)]"
                        }`}
                      >
                        <CheckIcon className="h-3 w-3" />
                      </span>
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/signup"
                className={`ha-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition-all ${
                  isPopular
                    ? "bg-[var(--accent)] text-white shadow-md shadow-indigo-500/20 hover:brightness-110"
                    : "border-[1.5px] border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--bg)]"
                }`}
              >
                <span>{isFree ? "Start for free" : `Get started with ${plan.name}`}</span>
                <span className="ha-arr">
                  <ArrowRightIcon className="h-4 w-4" />
                </span>
              </Link>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
