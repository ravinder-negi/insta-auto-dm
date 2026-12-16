"use client";

import { CloseIcon } from "@/components/icons";
import { formatDate, formatTime } from "@/lib/utils/format";
import {
  STATUS_META,
  StatusPill,
  iconButtonClass,
  iconButtonStyle,
  ruleStatus,
  targetLabel,
  type RuleTableRow,
} from "./RuleRowParts";

/** Slide-over drawer showing a quick preview of an AutoDM rule. */
export function RulePreviewDrawer({
  rule,
  onClose,
  onEdit,
}: {
  rule: RuleTableRow;
  onClose: () => void;
  onEdit: () => void;
}) {
  const status = ruleStatus(rule);
  const m = STATUS_META[status];
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close preview"
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="AutoDM preview"
        className="animate-fade-in-up relative flex h-full w-full max-w-[440px] flex-col gap-5.5 overflow-y-auto bg-white p-7 shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.5)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-widest uppercase" style={{ color: "var(--muted)" }}>
              DM preview
            </div>
            <h3 className="mt-1 truncate text-[28px] leading-tight font-extrabold tracking-tight">{rule.name}</h3>
          </div>
          <button type="button" aria-label="Close preview" onClick={onClose} className={iconButtonClass} style={iconButtonStyle}>
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3 rounded-[28px] border p-5" style={{ borderColor: "#E1D9FB", backgroundColor: "var(--secondary-soft-bg)" }}>
          <div className="flex items-center gap-2.5 rounded-2xl border bg-white p-3.5" style={{ borderColor: "var(--line)" }}>
            <span className="min-w-0 text-sm leading-snug">
              <span style={{ color: "var(--muted)" }}>Comment contains</span>
              <br />
              <strong className="break-words">
                {rule.keywordMatch === "any" ? "any comment" : rule.keywords.join(", ") || "—"}
              </strong>
            </span>
          </div>
          <div className="text-center text-xs font-semibold" style={{ color: "var(--muted)" }}>
            Auto DM from @{rule.accountHandle}
          </div>
          <div
            className="max-w-[90%] self-start rounded-[20px] rounded-bl-md border bg-white p-3.5 text-[15px] leading-snug break-words"
            style={{ borderColor: "var(--line)" }}
          >
            {rule.dm_message || "No message set yet."}
          </div>
        </div>

        <div className="flex flex-col">
          {[
            ["Status", <StatusPill key="s" status={status} />],
            ["Keyword", <strong key="k">{rule.keywordMatch === "any" ? "Any comment" : rule.keywords.join(", ")}</strong>],
            ["Account", <strong key="a">@{rule.accountHandle}</strong>],
            [
              "Post ID",
              <span key="t" className="truncate font-mono text-sm">
                {targetLabel(rule)}
              </span>,
            ],
            ["Created", <span key="c">{formatDate(rule.created_at)} · {formatTime(rule.created_at)}</span>],
          ].map(([label, value], i, arr) => (
            <div
              key={label as string}
              className={`flex items-center justify-between gap-3 py-3 ${i === arr.length - 1 ? "border-t border-b" : "border-t"}`}
              style={{ borderColor: "var(--line)" }}
            >
              <span style={{ color: "var(--muted)" }}>{label}</span>
              {value}
            </div>
          ))}
        </div>

        <div className="mt-auto flex gap-2.5">
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-[52px] flex-1 items-center justify-center rounded-full font-bold text-white"
            style={{ backgroundColor: "var(--primary)" }}
          >
            Edit rule
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] rounded-full border px-6 font-semibold"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            Close
          </button>
        </div>
        <p className="sr-only">{m.label}</p>
      </aside>
    </div>
  );
}
