"use client";

import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { unwrapActionResult, type ActionResult } from "@/lib/actions/result";
import { saveViewPreference } from "@/lib/viewPreference/client";

export type CollectionViewMode = "grid" | "list";
export type CollectionStatusFilter = "all" | "active" | "hidden";

export interface CollectionItemBase {
  id: string;
  is_active: boolean;
}

export function collectionErrorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

export function useCollectionManager<T extends CollectionItemBase>({
  items,
  initialView = "grid",
  viewStorageKey,
  matchesSearch,
  actions,
  labels,
}: {
  items: T[];
  initialView?: CollectionViewMode;
  viewStorageKey: string;
  matchesSearch: (item: T, query: string) => boolean;
  actions: {
    toggleActive: (id: string, isActive: boolean) => Promise<ActionResult>;
    remove: (id: string) => Promise<ActionResult>;
    removeMany: (ids: string[]) => Promise<ActionResult>;
    reorder: (orderedIds: string[]) => Promise<ActionResult>;
  };
  labels: {
    singular: string;
    plural: string;
  };
}) {
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CollectionStatusFilter>("all");
  const [editId, setEditId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const [pendingReorders, setPendingReorders] = useState(0);
  const reorderQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [view, setView] = useState<CollectionViewMode>(initialView);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function handleViewChange(next: CollectionViewMode) {
    setView(next);
    saveViewPreference(viewStorageKey, next);
  }

  const order = useMemo(() => {
    if (!localOrder) return items;
    const byId = new Map(items.map((item) => [item.id, item]));
    const reordered = localOrder
      .map((id) => byId.get(id))
      .filter((item): item is T => Boolean(item));
    const missing = items.filter((item) => !localOrder.includes(item.id));
    return [...reordered, ...missing];
  }, [items, localOrder]);

  const counts = useMemo(
    () => ({
      all: order.length,
      active: order.filter((item) => item.is_active).length,
      hidden: order.filter((item) => !item.is_active).length,
    }),
    [order]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return order.filter((item) => {
      if (statusFilter === "active" && !item.is_active) return false;
      if (statusFilter === "hidden" && item.is_active) return false;
      if (!query) return true;
      return matchesSearch(item, query);
    });
  }, [order, search, statusFilter, matchesSearch]);

  async function handleToggleActive(id: string, title: string, nextActive: boolean) {
    try {
      unwrapActionResult(await actions.toggleActive(id, nextActive));
      toast.success(`"${title}" ${nextActive ? "shown" : "hidden"} on your profile.`);
    } catch (err) {
      toast.error(collectionErrorMessage(err, `Failed to update ${labels.singular}.`));
    }
  }

  async function handleDelete(id: string, title: string) {
    setDeletingId(null);
    try {
      unwrapActionResult(await actions.remove(id));
      toast.success(`"${title}" deleted.`);
    } catch (err) {
      toast.error(collectionErrorMessage(err, `Failed to delete ${labels.singular}.`));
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
      unwrapActionResult(await actions.removeMany(ids));
      toast.success(`${ids.length} ${ids.length === 1 ? labels.singular : labels.plural} deleted.`);
      setSelected(new Set());
    } catch (err) {
      toast.error(collectionErrorMessage(err, `Failed to delete ${labels.plural}.`));
    }
  }

  function saveOrder(nextIds: string[]) {
    const previousIds = order.map((item) => item.id);
    setLocalOrder(nextIds);

    // Requests are chained so a slow response cannot land after a later drop.
    setPendingReorders((count) => count + 1);
    reorderQueueRef.current = reorderQueueRef.current
      .catch(() => {})
      .then(async () => unwrapActionResult(await actions.reorder(nextIds)))
      .catch((err) => {
        toast.error(collectionErrorMessage(err, `Failed to reorder ${labels.singular}.`));
        setLocalOrder(previousIds);
      })
      .finally(() => setPendingReorders((count) => count - 1));
  }

  function handleMove(id: string, direction: "up" | "down") {
    const index = order.findIndex((item) => item.id === id);
    const neighbor = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || neighbor < 0 || neighbor >= order.length) return;

    const nextIds = order.map((item) => item.id);
    [nextIds[index], nextIds[neighbor]] = [nextIds[neighbor], nextIds[index]];
    saveOrder(nextIds);
  }

  const selectedIds = filtered.filter((item) => selected.has(item.id)).map((item) => item.id);
  const allSelected = filtered.length > 0 && selectedIds.length === filtered.length;

  return {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    editId,
    setEditId,
    deletingId,
    setDeletingId,
    view,
    handleViewChange,
    order,
    counts,
    filtered,
    pendingReorders,
    selected,
    setSelected,
    selectedIds,
    allSelected,
    toggleSelected,
    handleToggleActive,
    handleDelete,
    handleBulkDelete,
    saveOrder,
    handleMove,
    isEmptyCollection: items.length === 0,
    isEmptyFiltered: items.length > 0 && filtered.length === 0,
  };
}
