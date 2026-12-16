"use client";

import type { ReactNode } from "react";
import { InfoIcon } from "@/components/icons";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { ATTACHMENT_SIZE_LIMITS, ATTACHMENT_TYPES } from "./shared";

const LINE = "var(--line)";
const MUTED = "var(--muted)";
const INK = "var(--ink)";

/** Choice between a plain-text DM and a generic-template card. Buttons are
 *  available either way; this only decides whether the card also gets its
 *  own image, subtitle and tap-through link. */
export function SendModeOption({
  active,
  title,
  note,
  proBadge = false,
  onClick,
}: {
  active: boolean;
  title: string;
  note: string;
  proBadge?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition-colors hover:bg-black/4 ${
        proBadge && !active ? "opacity-80" : ""
      }`}
      style={active ? { borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)" } : { borderColor: "var(--line)", backgroundColor: "#fff" }}
    >
      <span className="flex w-full flex-wrap items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
        <span
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2"
          style={active ? { borderColor: "var(--primary)", backgroundColor: "var(--primary)" } : { borderColor: "#C9C3D6" }}
        >
          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
        <span>{title}</span>
        {proBadge && <ProFeatureBadge />}
      </span>
      <span className="text-xs" style={{ color: "var(--muted)" }}>
        {note}
      </span>
    </button>
  );
}

/** Info icon next to "Attachment" that pops open every type's format/size
 *  rule at once, not just the one currently selected. */
export function AttachmentInfoTooltip({
  open,
  onShow,
  onHide,
}: {
  open: boolean;
  onShow: () => void;
  onHide: () => void;
}) {
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={onShow}
      onMouseLeave={onHide}
    >
      <button
        type="button"
        onFocus={onShow}
        onBlur={onHide}
        aria-label="Attachment format and size rules"
        aria-expanded={open}
        className="flex h-4 w-4 items-center justify-center rounded-full transition-colors hover:text-[var(--ink)]"
        style={{ color: "var(--muted-soft)" }}
      >
        <InfoIcon className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="animate-fade-in-up absolute bottom-6 left-0 z-20 w-64 rounded-xl border bg-white p-3 shadow-xl"
          style={{ borderColor: LINE }}
        >
          <p className="mb-1.5 text-xs font-semibold" style={{ color: INK }}>
            Attachment formats &amp; size limits
          </p>
          <ul className="flex flex-col gap-1">
            {ATTACHMENT_TYPES.map((type) => (
              <li key={type.value} className="text-xs" style={{ color: MUTED }}>
                <span className="font-semibold" style={{ color: INK }}>
                  {type.label}:
                </span>{" "}
                {ATTACHMENT_SIZE_LIMITS[type.value]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </span>
  );
}

/** Toggleable card for the DMs that go out ahead of the primary one. */
export function PreDmCard({
  icon,
  title,
  note,
  checked,
  proBadge = false,
  onChange,
  children,
}: {
  icon: ReactNode;
  title: string;
  note: string;
  checked: boolean;
  proBadge?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-2xl border p-3.5 transition-colors"
      style={checked ? { borderColor: "var(--secondary-border)", backgroundColor: "var(--secondary-faint-bg)" } : { borderColor: "var(--line)", backgroundColor: "#fff" }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm" style={{ color: "var(--primary)" }}>
            {icon}
          </span>
          <span>{title}</span>
          {proBadge && <ProFeatureBadge />}
        </p>
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            className="peer sr-only"
          />
          <div className="h-6 w-11 rounded-full bg-[var(--secondary-pale)] transition-colors peer-checked:bg-[var(--primary)]" />
          <div className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
        </label>
      </div>

      <p className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
        {note}
      </p>

      {checked && <div className="animate-fade-in-up mt-3">{children}</div>}
    </div>
  );
}
