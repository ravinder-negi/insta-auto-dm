"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, SparkleIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { createPlan, updatePlan, type PlanFormInput } from "../actions";
import type { Plan, PlanLimits } from "@/types";

const DEFAULT_LIMITS: PlanLimits = {
  max_accounts: 1,
  max_rules: 3,
  max_monthly_dms: 500,
  max_flows: 1,
  allow_broadcasts: false,
  allow_lead_magnets: false,
  allow_products: false,
  allow_csv_export: false,
  full_analytics: false,
  remove_branding: false,
};

const FEATURE_FLAGS: { key: keyof Pick<
  PlanLimits,
  | "allow_broadcasts"
  | "allow_lead_magnets"
  | "allow_products"
  | "allow_csv_export"
  | "full_analytics"
  | "remove_branding"
>; label: string }[] = [
  { key: "allow_broadcasts", label: "Broadcast DMs" },
  { key: "allow_lead_magnets", label: "Lead magnets" },
  { key: "allow_products", label: "Products" },
  { key: "allow_csv_export", label: "CSV lead export" },
  { key: "full_analytics", label: "Full analytics" },
  { key: "remove_branding", label: "Remove DMLink branding" },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseNullableInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) || parsed < 0 ? null : parsed;
}

export function AdminPlanFormModal({
  open,
  plan,
  nextSortOrder,
  onClose,
}: {
  open: boolean;
  plan: Plan | null;
  nextSortOrder: number;
  onClose: () => void;
}) {
  const isEdit = Boolean(plan);
  const toast = useToast();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("");
  const [monthlyPrice, setMonthlyPrice] = useState("0");
  const [yearlyPrice, setYearlyPrice] = useState("0");
  const [currency, setCurrency] = useState("USD");
  const [sortOrder, setSortOrder] = useState("1");
  const [isPopular, setIsPopular] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [featuresText, setFeaturesText] = useState("");
  const [limits, setLimits] = useState<PlanLimits>(DEFAULT_LIMITS);
  const [providerMonthlyId, setProviderMonthlyId] = useState("");
  const [providerYearlyId, setProviderYearlyId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (plan) {
      setName(plan.name);
      setSlug(plan.slug);
      setSlugTouched(true);
      setTagline(plan.tagline);
      setMonthlyPrice(String(plan.monthly_price_cents / 100));
      setYearlyPrice(String(plan.yearly_price_cents / 100));
      setCurrency(plan.currency);
      setSortOrder(String(plan.sort_order));
      setIsPopular(plan.is_popular);
      setIsActive(plan.is_active);
      setFeaturesText((plan.features ?? []).join("\n"));
      setLimits({ ...DEFAULT_LIMITS, ...plan.limits });
      setProviderMonthlyId(plan.provider_monthly_id ?? "");
      setProviderYearlyId(plan.provider_yearly_id ?? "");
    } else {
      setName("");
      setSlug("");
      setSlugTouched(false);
      setTagline("");
      setMonthlyPrice("0");
      setYearlyPrice("0");
      setCurrency("USD");
      setSortOrder(String(nextSortOrder));
      setIsPopular(false);
      setIsActive(true);
      setFeaturesText("");
      setLimits(DEFAULT_LIMITS);
      setProviderMonthlyId("");
      setProviderYearlyId("");
    }
  }, [open, plan, nextSortOrder]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const monthlyNum = Number.parseFloat(monthlyPrice || "0");
    const yearlyNum = Number.parseFloat(yearlyPrice || "0");
    if (Number.isNaN(monthlyNum) || Number.isNaN(yearlyNum)) {
      setError("Please enter valid numeric prices.");
      setSubmitting(false);
      return;
    }

    const payload: PlanFormInput = {
      name,
      slug,
      tagline,
      monthly_price_cents: Math.round(monthlyNum * 100),
      yearly_price_cents: Math.round(yearlyNum * 100),
      currency,
      sort_order: Number.parseInt(sortOrder || "0", 10) || 0,
      is_popular: isPopular,
      is_active: isActive,
      features: featuresText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      limits,
      provider_monthly_id: providerMonthlyId || null,
      provider_yearly_id: providerYearlyId || null,
    };

    try {
      const result = plan
        ? await updatePlan(plan.id, payload)
        : await createPlan(payload);

      if (!result.ok) {
        setError(result.error);
        setSubmitting(false);
        return;
      }

      toast.success(isEdit ? `${name} plan updated.` : `${name} plan created.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan.");
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close modal"
        onClick={() => !submitting && onClose()}
        className="absolute inset-0 bg-[rgba(21,19,28,0.5)] backdrop-blur-[3px]"
      />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-plan-modal-title"
        className="animate-fade-in-up thin-scrollbar relative flex max-h-[90dvh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-[30px] border border-[var(--line)] bg-white p-6 shadow-[0_50px_90px_-30px_rgba(21,19,28,0.7)] sm:p-8 dark:border-white/10 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--tint)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
              <SparkleIcon className="h-3.5 w-3.5" />
              {isEdit ? "Edit plan" : "New plan"}
            </span>
            <h2
              id="admin-plan-modal-title"
              className="font-display m-0 text-2xl font-extrabold tracking-[-0.03em]"
            >
              {isEdit ? `Update ${plan?.name}` : "Create a subscription plan"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[var(--muted)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-tint)] px-4 py-3 text-sm font-medium text-[var(--danger-deep)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Plan name
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              placeholder="e.g. Pro"
              className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Slug
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              placeholder="e.g. pro"
              className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 font-mono text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Tagline
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Short description shown on the plan card"
            className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Monthly ($)
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
              className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Yearly ($/mo)
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={yearlyPrice}
              onChange={(e) => setYearlyPrice(e.target.value)}
              className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Currency
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            >
              <option value="USD">USD</option>
              <option value="INR">INR</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Sort order
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
            />
          </label>
        </div>

        {/* Numeric limits */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Usage Quotas</span>
            <span className="text-xs text-[var(--muted)]">Leave blank for unlimited</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Max IG accounts
              <input
                type="number"
                min="0"
                placeholder="Unlimited"
                value={limits.max_accounts ?? ""}
                onChange={(e) =>
                  setLimits((prev) => ({ ...prev, max_accounts: parseNullableInt(e.target.value) }))
                }
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Max AutoDM rules
              <input
                type="number"
                min="0"
                placeholder="Unlimited"
                value={limits.max_rules ?? ""}
                onChange={(e) =>
                  setLimits((prev) => ({ ...prev, max_rules: parseNullableInt(e.target.value) }))
                }
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Max monthly DMs
              <input
                type="number"
                min="0"
                placeholder="Unlimited"
                value={limits.max_monthly_dms ?? ""}
                onChange={(e) =>
                  setLimits((prev) => ({
                    ...prev,
                    max_monthly_dms: parseNullableInt(e.target.value),
                  }))
                }
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Max DM flows
              <input
                type="number"
                min="0"
                placeholder="Unlimited"
                value={limits.max_flows ?? ""}
                onChange={(e) =>
                  setLimits((prev) => ({ ...prev, max_flows: parseNullableInt(e.target.value) }))
                }
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-3">
            {FEATURE_FLAGS.map((flag) => (
              <label key={flag.key} className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(limits[flag.key])}
                  onChange={(e) =>
                    setLimits((prev) => ({ ...prev, [flag.key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[var(--primary)]"
                />
                {flag.label}
              </label>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Feature bullets (one per line)
          <textarea
            rows={4}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            placeholder={"Up to 3 Instagram accounts\nUnlimited AutoDM rules\n10,000 DMs / month"}
            className="rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[var(--primary)]"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--muted)]">
            Provider monthly price ID (optional)
            <input
              type="text"
              value={providerMonthlyId}
              onChange={(e) => setProviderMonthlyId(e.target.value)}
              placeholder="price_..."
              className="rounded-xl border border-[var(--line)] px-3.5 py-2 font-mono text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--muted)]">
            Provider yearly price ID (optional)
            <input
              type="text"
              value={providerYearlyId}
              onChange={(e) => setProviderYearlyId(e.target.value)}
              placeholder="price_..."
              className="rounded-xl border border-[var(--line)] px-3.5 py-2 font-mono text-sm font-normal text-[var(--ink)] outline-none focus:border-[var(--primary)]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={isPopular}
              onChange={(e) => setIsPopular(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            Highlight as Popular
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--primary)]"
            />
            Active (visible to users)
          </label>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[var(--line)] pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-11 rounded-full border-[1.5px] border-[var(--line)] bg-white px-5 text-sm font-bold text-[var(--ink)] hover:border-[var(--ink)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--primary)] px-6 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-60"
          >
            {submitting && <Spinner className="h-3.5 w-3.5 border-white/40 border-t-white" />}
            {isEdit ? "Save changes" : "Create plan"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
