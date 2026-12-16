"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { SearchField } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { AutomationStatusChips, type AutomationStatusFilter } from "@/components/ui/AutomationStatusChips";
import { formatDate, formatTime } from "@/lib/utils/format";
import {
  BoltIcon,
  GridIcon,
  InstagramIcon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/icons";
import { useBilling } from "@/components/billing/BillingProvider";
import { useToast } from "@/components/ui/Toast";
import { deleteRule, deleteRules, duplicateRule, toggleRuleActive } from "@/features/rules/actions";
import { unwrapActionResult } from "@/lib/actions/result";
import { NewRuleButton } from "./NewRuleButton";
import { RuleFormModal } from "./RuleFormModal";
import { RulePreviewDrawer } from "./RulePreviewDrawer";
import {
  KeywordChip,
  RuleActions,
  SelectBox,
  StatusPill,
  ToggleSwitch,
  ruleStatus,
  targetLabel,
  type AccountFilterOption,
  type RuleTableRow,
} from "./RuleRowParts";
import { saveViewPreference } from "@/lib/viewPreference/client";
import { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

export type { AccountFilterOption, RuleTableRow };

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

type ViewMode = "card" | "list";

const VIEW_STORAGE_KEY = VIEW_PREFERENCE_KEYS.rules;

export function RulesTable({
  rules,
  accounts,
  initialView = "card",
}: {
  rules: RuleTableRow[];
  accounts: AccountFilterOption[];
  initialView?: ViewMode;
}) {
  const [query, setQuery] = useState("");
  const [accountId, setAccountId] = useState("all");
  const [status, setStatus] = useState<AutomationStatusFilter>("all");
  const [editRuleId, setEditRuleId] = useState<string | null>(null);
  const [previewRuleId, setPreviewRuleId] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(initialView);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toast = useToast();
  const { currentPlan } = useBilling();
  const canCaptureEmail = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_email_capture)
    : true;
  const router = useRouter();


  function handleViewChange(next: ViewMode) {
    setView(next);
    saveViewPreference(VIEW_STORAGE_KEY, next);
  }

  async function handleToggle(id: string, name: string, nextActive: boolean) {
    try {
      unwrapActionResult(await toggleRuleActive(id, nextActive));
      toast.success(`"${name}" ${nextActive ? "activated" : "paused"}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update AutoDM."));
    }
  }

  async function handleDuplicate(id: string, name: string) {
    try {
      unwrapActionResult(await duplicateRule(id));
      toast.success(`Duplicated "${name}".`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to duplicate AutoDM."));
    }
  }

  async function handleDelete(id: string, name: string) {
    try {
      unwrapActionResult(await deleteRule(id));
      toast.success(`"${name}" deleted.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete AutoDM."));
    }
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleBulkDelete(ids: string[]) {
    try {
      unwrapActionResult(await deleteRules(ids));
      toast.success(`${ids.length} AutoDM${ids.length === 1 ? "" : "s"} deleted.`);
      setSelected(new Set());
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete AutoDMs."));
    }
  }

  const counts = useMemo(() => {
    const result = { all: rules.length, active: 0, paused: 0, disabled: 0 };
    for (const rule of rules) result[ruleStatus(rule)] += 1;
    return result;
  }, [rules]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rules.filter((rule) => {
      if (status !== "all" && ruleStatus(rule) !== status) return false;
      if (accountId !== "all" && rule.accountId !== accountId) return false;
      if (!needle) return true;
      return `${rule.name} ${rule.keywords.join(" ")} ${rule.accountHandle}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rules, query, accountId, status]);

  // Only rules still on the page count — a filter change or a delete elsewhere
  // can leave stale ids in the set.
  const selectedIds = visible.filter((rule) => selected.has(rule.id)).map((rule) => rule.id);
  const allSelected = visible.length > 0 && selectedIds.length === visible.length;

  const previewRule = rules.find((rule) => rule.id === previewRuleId) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AutomationStatusChips counts={counts} value={status} onChange={setStatus} />

        <div className="flex flex-wrap items-center gap-2">
          <SearchField value={query} onChange={setQuery} placeholder="Search AutoDMs..." className="sm:w-48" />
          <div className="sm:w-44">
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger aria-label="Filter by account" className="relative pl-9">
                <InstagramIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All accounts</SelectItem>
                {accounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    @{account.handle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="inline-flex rounded-full border p-1" style={{ borderColor: "var(--line)", backgroundColor: "#fff" }}>
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={view === "card"}
              onClick={() => handleViewChange("card")}
              className="flex h-9 w-10 items-center justify-center rounded-full transition-colors"
              style={{ backgroundColor: view === "card" ? "var(--ink)" : "transparent", color: view === "card" ? "#fff" : "var(--ink)" }}
            >
              <GridIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={view === "list"}
              onClick={() => handleViewChange("list")}
              className="flex h-9 w-10 items-center justify-center rounded-full transition-colors"
              style={{ backgroundColor: view === "list" ? "var(--ink)" : "transparent", color: view === "list" ? "#fff" : "var(--ink)" }}
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
          <NewRuleButton className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-[var(--primary)] px-6 text-[15px] font-bold text-white transition-transform hover:-translate-y-0.5">
            <PlusIcon className="h-4 w-4" />
            New rule
          </NewRuleButton>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3"
          style={{ borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)" }}
        >
          <SelectBox
            checked={allSelected}
            label="Select all shown AutoDMs"
            onChange={() =>
              setSelected(allSelected ? new Set() : new Set(visible.map((rule) => rule.id)))
            }
          />
          <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {selectedIds.length} selected
          </span>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="rounded-full border px-4 py-2 text-sm font-semibold"
            style={{ borderColor: "var(--line)", backgroundColor: "#fff", color: "var(--ink)" }}
          >
            Clear
          </button>
          <ConfirmAction
            action={() => handleBulkDelete(selectedIds)}
            title={`Delete ${selectedIds.length} AutoDM${selectedIds.length === 1 ? "" : "s"}?`}
            description="They will stop replying to comments. This can't be undone."
            confirmLabel={`Delete ${selectedIds.length}`}
            trigger={
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: "var(--danger-border)", backgroundColor: "#fff", color: "var(--danger-strong)" }}
              >
                <TrashIcon className="h-4 w-4" />
                Delete selected
              </button>
            }
          />
        </div>
      )}

      {visible.length === 0 ? (
        <p
          className="flex items-center justify-center gap-2 rounded-2xl border px-5 py-14 text-sm"
          style={{ borderColor: "var(--line)", color: "var(--muted)" }}
        >
          <SearchIcon className="h-4 w-4" />
          No AutoDMs match the current filters.
        </p>
      ) : view === "card" ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((rule) => {
            const rStatus = ruleStatus(rule);
            return (
              <div
                key={rule.id}
                className="flex flex-col gap-4.5 rounded-[30px] border p-5.5"
                style={{ borderColor: "var(--line)", backgroundColor: "#fff" }}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-3">
                    <SelectBox
                      checked={selected.has(rule.id)}
                      label={`Select ${rule.name}`}
                      onChange={() => toggleSelected(rule.id)}
                    />
                    <StatusPill status={rStatus} />
                  </span>
                  <form action={() => handleToggle(rule.id, rule.name, !rule.is_active)}>
                    <ToggleSwitch isActive={rule.is_active} />
                  </form>
                </div>

                <div>
                  <h3 className="text-[22px] leading-tight font-extrabold tracking-tight" style={{ color: "var(--ink)" }}>
                    {rule.name}
                  </h3>
                  <div className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    Created {formatDate(rule.created_at)} · {formatTime(rule.created_at)}
                  </div>
                </div>

                <div className="rounded-[22px] border p-4.5" style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}>
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10.5 w-10.5 shrink-0 items-center justify-center rounded-2xl text-white"
                      style={{ backgroundColor: "var(--primary)" }}
                    >
                      <BoltIcon className="h-5 w-5" />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                        When a comment contains
                      </span>
                      <KeywordChip rule={rule} />
                    </span>
                  </div>
                  <div className="relative ml-5 h-6.5 w-0.5" style={{ backgroundColor: "#CFC6F5" }} />
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10.5 w-10.5 shrink-0 items-center justify-center rounded-2xl text-white"
                      style={{ backgroundColor: "var(--violet)" }}
                    >
                      <BoltIcon className="h-5 w-5" />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                        Send an automatic DM from
                      </span>
                      <span className="inline-flex items-center gap-2 text-sm font-bold">
                        <Avatar name={rule.accountHandle} size="sm" muted={!rule.accountActive} />@{rule.accountHandle}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs" style={{ color: "var(--muted)" }}>
                  <span className="font-semibold">Post ID</span>
                  <span className="truncate font-mono" style={{ color: "var(--ink)" }} title={targetLabel(rule)}>
                    {targetLabel(rule)}
                  </span>
                </div>

                <div className="flex items-center gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}>
                  <RuleActions
                    rule={rule}
                    showLeads={canCaptureEmail}
                    onToggle={() => handleToggle(rule.id, rule.name, !rule.is_active)}
                    onPreview={() => setPreviewRuleId(rule.id)}
                    onEdit={() => setEditRuleId(rule.id)}
                    onDuplicate={() => handleDuplicate(rule.id, rule.name)}
                    onDelete={() => handleDelete(rule.id, rule.name)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((rule) => {
            const rStatus = ruleStatus(rule);
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center gap-4 rounded-[24px] border p-4"
                style={{ borderColor: "var(--line)", backgroundColor: "#fff" }}
              >
                <div className="flex min-w-0 flex-1 basis-[220px] items-center gap-3.5">
                  <SelectBox
                    checked={selected.has(rule.id)}
                    label={`Select ${rule.name}`}
                    onChange={() => toggleSelected(rule.id)}
                  />
                  <span
                    className="flex h-11.5 w-11.5 shrink-0 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
                  >
                    <BoltIcon className="h-5 w-5" />
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-base font-bold">{rule.name}</span>
                    <span className="text-xs" style={{ color: "var(--muted)" }}>
                      {formatDate(rule.created_at)} · {formatTime(rule.created_at)}
                    </span>
                  </span>
                </div>
                <KeywordChip rule={rule} />
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Avatar name={rule.accountHandle} size="sm" muted={!rule.accountActive} />@{rule.accountHandle}
                </span>
                <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                  {targetLabel(rule)}
                </span>
                <StatusPill status={rStatus} />
                <RuleActions
                  rule={rule}
                  showLeads={canCaptureEmail}
                  onToggle={() => handleToggle(rule.id, rule.name, !rule.is_active)}
                  onPreview={() => setPreviewRuleId(rule.id)}
                  onEdit={() => setEditRuleId(rule.id)}
                  onDuplicate={() => handleDuplicate(rule.id, rule.name)}
                  onDelete={() => handleDelete(rule.id, rule.name)}
                />
              </div>
            );
          })}
        </div>
      )}

      {editRuleId && (
        <RuleFormModal
          ruleId={editRuleId}
          onClose={() => setEditRuleId(null)}
          onSaved={() => {
            setEditRuleId(null);
            toast.success("AutoDM updated.");
            router.refresh();
          }}
        />
      )}

      {previewRule && (
        <RulePreviewDrawer rule={previewRule} onClose={() => setPreviewRuleId(null)} onEdit={() => {
          setEditRuleId(previewRule.id);
          setPreviewRuleId(null);
        }} />
      )}
    </div>
  );
}
