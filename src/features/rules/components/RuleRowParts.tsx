"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import {
  CopyIcon,
  EyeIcon,
  MailIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import {
  AutomationKeywordChip,
  AutomationSelectBox,
  AutomationStatusPill,
  AutomationToggleSwitch,
  STATUS_META,
  getAutomationStatus,
  iconButtonClass,
  iconButtonDangerStyle,
  iconButtonStyle,
  type AccountFilterOption,
  type AutomationStatus,
  type ViewMode,
} from "@/features/automation/components/AutomationTableParts";

export {
  AutomationSelectBox as SelectBox,
  AutomationStatusPill as StatusPill,
  STATUS_META,
  getAutomationStatus as ruleStatus,
  iconButtonClass,
  iconButtonDangerStyle,
  iconButtonStyle,
  type AccountFilterOption,
  type AutomationStatus,
  type ViewMode,
};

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

export function KeywordChip({ rule }: { rule: RuleTableRow }) {
  return (
    <AutomationKeywordChip
      keywordMatch={rule.keywordMatch}
      keywords={rule.keywords}
    />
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

export function ToggleSwitch({ isActive }: { isActive: boolean }) {
  return <AutomationToggleSwitch isActive={isActive} itemLabel="AutoDM" />;
}

export function DuplicateButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      title="Duplicate AutoDM"
      aria-label="Duplicate AutoDM"
      disabled={pending}
      className={iconButtonClass}
      style={iconButtonStyle}
    >
      {pending ? (
        <Spinner className="h-4 w-4 border-current/30 border-t-current" />
      ) : (
        <CopyIcon className="h-4 w-4" />
      )}
    </button>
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
      <button
        type="button"
        title="Preview DM"
        aria-label={`Preview DM for ${rule.name}`}
        onClick={onPreview}
        className={iconButtonClass}
        style={iconButtonStyle}
      >
        <EyeIcon className="h-4 w-4" />
      </button>
      <button
        type="button"
        title="Edit AutoDM"
        aria-label={`Edit ${rule.name}`}
        onClick={onEdit}
        className={iconButtonClass}
        style={iconButtonStyle}
      >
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
          <button
            type="button"
            title="Delete AutoDM"
            aria-label={`Delete ${rule.name}`}
            className={iconButtonClass}
            style={iconButtonDangerStyle}
          >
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
