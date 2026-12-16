"use client";

import { useFormStatus } from "react-dom";
import { CheckIcon, GridIcon, ListIcon } from "@/components/icons";

const KEYWORD_PREVIEW_LIMIT = 3;

export type AutomationStatus = "active" | "paused" | "disabled";
export type ViewMode = "card" | "list";

export interface AccountFilterOption {
  id: string;
  handle: string;
}

export const STATUS_META: Record<
  AutomationStatus,
  { label: string; bg: string; fg: string; dot: string }
> = {
  active: { label: "Active", bg: "var(--success-tint)", fg: "var(--success-text)", dot: "var(--success)" },
  paused: { label: "Paused", bg: "var(--warning-tint)", fg: "var(--warning-text)", dot: "var(--warning)" },
  disabled: { label: "Account paused", bg: "var(--danger-tint)", fg: "var(--danger-deep)", dot: "var(--danger)" },
};

export function getAutomationStatus(item: {
  accountActive: boolean;
  is_active: boolean;
}): AutomationStatus {
  if (!item.accountActive) return "disabled";
  return item.is_active ? "active" : "paused";
}

export function AutomationStatusPill({ status }: { status: AutomationStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
      style={{ backgroundColor: m.bg, color: m.fg }}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${status === "active" ? "animate-pulse-soft" : ""}`}
        style={{ backgroundColor: m.dot }}
      />
      {m.label}
    </span>
  );
}

export function AutomationKeywordChip({
  keywordMatch,
  keywords,
}: {
  keywordMatch: "specific" | "any";
  keywords: string[];
}) {
  if (keywordMatch === "any") {
    return (
      <span
        className="rounded-full px-3 py-1 text-sm font-bold"
        style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
      >
        Any comment
      </span>
    );
  }
  const shown = keywords.slice(0, KEYWORD_PREVIEW_LIMIT);
  const hidden = keywords.length - shown.length;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {shown.map((keyword) => (
        <span
          key={keyword}
          className="rounded-full px-3 py-1 text-sm font-bold"
          style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
        >
          {keyword}
        </span>
      ))}
      {hidden > 0 && (
        <span
          className="rounded-full px-2.5 py-1 text-xs font-bold"
          style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
        >
          +{hidden}
        </span>
      )}
    </span>
  );
}

export const iconButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-full border transition-colors";
export const iconButtonStyle = {
  borderColor: "var(--line)",
  backgroundColor: "#fff",
  color: "var(--ink)",
};
export const iconButtonDangerStyle = {
  borderColor: "var(--danger-border)",
  backgroundColor: "#fff",
  color: "var(--danger-strong)",
};

export function AutomationToggleSwitch({
  isActive,
  itemLabel,
}: {
  isActive: boolean;
  itemLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={isActive}
      disabled={pending}
      aria-label={isActive ? `Pause this ${itemLabel}` : `Activate this ${itemLabel}`}
      title={isActive ? `Pause ${itemLabel}` : `Activate ${itemLabel}`}
      className="flex h-[34px] w-[56px] shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-60"
      style={{ backgroundColor: isActive ? "var(--success)" : "var(--secondary-pale)" }}
    >
      {pending ? (
        <span className="mx-auto h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
      ) : (
        <span
          className="h-[26px] w-[26px] rounded-full bg-white shadow transition-transform"
          style={{ transform: isActive ? "translateX(22px)" : "translateX(0)" }}
        />
      )}
    </button>
  );
}

export function AutomationSelectBox({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <span className="relative inline-flex h-[18px] w-[18px] shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="peer h-full w-full cursor-pointer appearance-none rounded-[6px] border-[1.5px] bg-white transition-colors hover:border-[var(--primary)] checked:border-[var(--primary)] checked:bg-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
        style={{ borderColor: checked ? undefined : "var(--secondary-border)" }}
      />
      <CheckIcon className="pointer-events-none absolute top-1/2 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-checked:opacity-100" />
    </span>
  );
}

export function ViewModeToggle({
  view,
  onChange,
}: {
  view: ViewMode;
  onChange: (next: ViewMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="View layout"
      className="inline-flex h-10 shrink-0 items-center rounded-full border bg-white p-1"
      style={{ borderColor: "var(--line)" }}
    >
      {(
        [
          ["card", GridIcon, "Card view"],
          ["list", ListIcon, "List view"],
        ] as const
      ).map(([mode, Icon, label]) => {
        const active = view === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => onChange(mode)}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
            style={
              active
                ? { backgroundColor: "var(--ink)", color: "#fff" }
                : { color: "var(--muted)" }
            }
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}
