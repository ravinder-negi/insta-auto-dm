"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  MailIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";

const KEYWORD_PREVIEW_LIMIT = 3;

export interface RuleTableRow {
  id: string;
  name: string;
  triggerType: string;
  keywordMatch: "specific" | "any";
  keywords: string[];
  instagram_media_id: string | null;
  instagram_media_shortcode: string | null;
  require_follow: boolean;
  dm_message: string;
  is_active: boolean;
  created_at: string;
  accountId: string | null;
  accountHandle: string;
  accountActive: boolean;
}

export interface AccountFilterOption {
  id: string;
  handle: string;
}

export const STATUS_META: Record<
  "active" | "paused" | "disabled",
  { label: string; bg: string; fg: string; dot: string }
> = {
  active: { label: "Active", bg: "var(--success-tint)", fg: "var(--success-text)", dot: "var(--success)" },
  paused: { label: "Paused", bg: "var(--warning-tint)", fg: "var(--warning-text)", dot: "var(--warning)" },
  disabled: { label: "Account paused", bg: "var(--danger-tint)", fg: "var(--danger-deep)", dot: "var(--danger)" },
};

export function ruleStatus(rule: RuleTableRow): "active" | "paused" | "disabled" {
  if (!rule.accountActive) return "disabled";
  return rule.is_active ? "active" : "paused";
}

export function StatusPill({ status }: { status: "active" | "paused" | "disabled" }) {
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

export function KeywordChip({ rule }: { rule: RuleTableRow }) {
  if (rule.keywordMatch === "any") {
    return (
      <span
        className="rounded-full px-3 py-1 text-sm font-bold"
        style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
      >
        Any comment
      </span>
    );
  }
  const shown = rule.keywords.slice(0, KEYWORD_PREVIEW_LIMIT);
  const hidden = rule.keywords.length - shown.length;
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
        <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}>
          +{hidden}
        </span>
      )}
    </span>
  );
}

export function targetLabel(rule: RuleTableRow) {
  if (rule.instagram_media_id) return rule.instagram_media_id;
  if (rule.instagram_media_shortcode) return rule.instagram_media_shortcode;
  if (rule.triggerType === "story_reply") return "Any story";
  if (rule.triggerType === "post_share") return "Any post/reel";
  if (rule.triggerType === "dm_keyword") return "Direct messages";
  return "All posts";
}

export const iconButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-full border transition-colors";
export const iconButtonStyle = { borderColor: "var(--line)", backgroundColor: "#fff", color: "var(--ink)" };
export const iconButtonDangerStyle = { borderColor: "var(--danger-border)", backgroundColor: "#fff", color: "var(--danger-strong)" };

export function ToggleSwitch({ isActive }: { isActive: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={isActive}
      disabled={pending}
      aria-label={isActive ? "Pause this AutoDM" : "Activate this AutoDM"}
      title={isActive ? "Pause AutoDM" : "Activate AutoDM"}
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

export function DuplicateButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" title="Duplicate AutoDM" aria-label="Duplicate AutoDM" disabled={pending} className={iconButtonClass} style={iconButtonStyle}>
      {pending ? <Spinner className="h-4 w-4 border-current/30 border-t-current" /> : <CopyIcon className="h-4 w-4" />}
    </button>
  );
}

export function SelectBox({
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

export function RuleActions({
  rule,
  showLeads,
  onToggle,
  onPreview,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  rule: RuleTableRow;
  showLeads: boolean;
  onToggle: () => void;
  onPreview: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" title="Preview DM" aria-label={`Preview DM for ${rule.name}`} onClick={onPreview} className={iconButtonClass} style={iconButtonStyle}>
        <EyeIcon className="h-4 w-4" />
      </button>
      <button type="button" title="Edit AutoDM" aria-label={`Edit ${rule.name}`} onClick={onEdit} className={iconButtonClass} style={iconButtonStyle}>
        <PencilIcon className="h-4 w-4" />
      </button>
      <form action={onDuplicate}>
        <DuplicateButton />
      </form>
      {showLeads && (
        <Link
          href={`/dashboard/rules/${rule.id}/leads`}
          title="View collected emails"
          aria-label={`View emails collected by ${rule.name}`}
          className={iconButtonClass}
          style={iconButtonStyle}
        >
          <MailIcon className="h-4 w-4" />
        </Link>
      )}
      <ConfirmAction
        action={async () => onDelete()}
        title="Delete this AutoDM?"
        description={`"${rule.name}" will stop replying to comments. This can't be undone.`}
        confirmLabel="Delete AutoDM"
        trigger={
          <button type="button" title="Delete AutoDM" aria-label={`Delete ${rule.name}`} className={iconButtonClass} style={iconButtonDangerStyle}>
            <TrashIcon className="h-4 w-4" />
          </button>
        }
      />
      <span className="flex-1" />
      <form action={onToggle}>
        <ToggleSwitch isActive={rule.is_active} />
      </form>
    </div>
  );
}
