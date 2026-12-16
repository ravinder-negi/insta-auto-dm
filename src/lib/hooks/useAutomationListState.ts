"use client";

import { useMemo, useState } from "react";
import type { AutomationStatusFilter } from "@/components/ui/AutomationStatusChips";
import {
  getAutomationStatus,
  type ViewMode,
} from "@/features/automation/components/AutomationTableParts";
import { saveViewPreference } from "@/lib/viewPreference/client";
import type { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

type ViewPreferenceKey =
  (typeof VIEW_PREFERENCE_KEYS)[keyof typeof VIEW_PREFERENCE_KEYS];

export interface AutomationListItem {
  id: string;
  accountId: string | null;
  accountActive: boolean;
  is_active: boolean;
}

/** Shared filter, view-mode, and selection state for RulesTable and FlowsTable. */
export function useAutomationListState<T extends AutomationListItem>({
  items,
  initialView,
  viewStorageKey,
  matchesQuery,
}: {
  items: T[];
  initialView: ViewMode;
  viewStorageKey: ViewPreferenceKey;
  matchesQuery: (item: T, q: string) => boolean;
}) {
  const [query, setQuery] = useState("");
  const [accountId, setAccountId] = useState("all");
  const [status, setStatus] = useState<AutomationStatusFilter>("all");
  const [view, setView] = useState<ViewMode>(initialView);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function handleViewChange(next: ViewMode) {
    setView(next);
    saveViewPreference(viewStorageKey, next);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (accountId !== "all" && item.accountId !== accountId) return false;
      if (status !== "all" && getAutomationStatus(item) !== status) return false;
      if (!q) return true;
      return matchesQuery(item, q);
    });
  }, [items, accountId, status, query, matchesQuery]);

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected =
    filtered.length > 0 && filtered.every((item) => selected.has(item.id));

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(filtered.map((item) => item.id)));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function resetFilters() {
    setQuery("");
    setAccountId("all");
    setStatus("all");
  }

  return {
    query,
    setQuery,
    accountId,
    setAccountId,
    status,
    setStatus,
    view,
    handleViewChange,
    selected,
    setSelected,
    filtered,
    allSelected,
    toggleOne,
    toggleAll,
    clearSelection,
    resetFilters,
  };
}
