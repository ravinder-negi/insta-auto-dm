"use client";

import { useState, type ReactNode } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";
import { fieldClass } from "@/components/ui/controls";

/** Add-on-Enter list of short strings, rendered as removable chips. */
export function ChipInput({
  label,
  placeholder,
  values,
  maxItems,
  onUpgrade,
  onChange,
  hint,
}: {
  label: string;
  placeholder: string;
  values: string[];
  maxItems: number | null;
  onUpgrade?: () => void;
  onChange: (values: string[]) => void;
  hint?: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const full = maxItems !== null && values.length >= maxItems;

  function add() {
    const value = draft.trim();
    if (!value || full) return;

    const duplicate = values.some(
      (existing) => existing.toLowerCase() === value.toLowerCase()
    );
    if (!duplicate) onChange([...values, value]);

    setDraft("");
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {label}
        </p>
        {maxItems !== null && (
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span style={{ color: full ? "var(--warning-text)" : "var(--muted)" }}>
              {values.length}/{maxItems} {maxItems === 1 ? "word" : "words"}
            </span>
            {full && onUpgrade && (
              <button
                type="button"
                onClick={onUpgrade}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:brightness-95"
              >
                Upgrade for more
              </button>
            )}
          </div>
        )}
      </div>

      <div className="relative mt-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add();
            }
          }}
          disabled={full}
          placeholder={full ? `Limit of ${maxItems} keywords reached` : placeholder}
          autoComplete="off"
          className={`${fieldClass} pr-24`}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim() || full}
          className="absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--secondary-soft-bg)] disabled:opacity-40"
          style={{ borderColor: "var(--line)", backgroundColor: "#fff", color: "var(--ink)" }}
        >
          <PlusIcon className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {values.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex items-center gap-1.5 rounded-full py-1 pr-1.5 pl-3 text-xs font-bold"
              style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
            >
              {value}
              <button
                type="button"
                aria-label={`Remove ${value}`}
                onClick={() =>
                  onChange(values.filter((existing) => existing !== value))
                }
                className="flex h-4.5 w-4.5 items-center justify-center rounded-full transition-colors hover:bg-[var(--violet)]/15"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {hint && (
        <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
          {hint}
        </p>
      )}
    </div>
  );
}
