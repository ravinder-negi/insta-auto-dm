"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { LinkInBioRowMenu } from "@/components/ui/LinkInBioRowMenu";
import {
  SortableItem,
  SortableList,
  type SortableItemRenderProps,
} from "@/components/ui/SortableList";
import {
  ActiveToggle,
  BulkDeleteBar,
  CollectionToolbar,
  DeleteConfirmBar,
  IconCircleButton,
  SelectBox,
  StatusBadgePill,
} from "@/components/ui/LinkInBioCollection";
import {
  DocumentIcon,
  GiftIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/icons";
import {
  deleteLeadMagnet,
  deleteLeadMagnets,
  reorderLeadMagnets,
  toggleLeadMagnetActive,
} from "@/features/lead-magnets/actions";
import { useCollectionManager, type CollectionViewMode } from "@/lib/hooks/useCollectionManager";
import { displayFont, linkInBioGradientFor } from "@/lib/linkInBioTheme";
import { LeadMagnetFormModal } from "./LeadMagnetFormModal";
import { NewLeadMagnetButton } from "./NewLeadMagnetButton";
import { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

export interface LeadMagnetRow {
  id: string;
  title: string;
  cover_url: string | null;
  file_name: string | null;
  is_active: boolean;
  leadCount: number;
}

const VIEW_STORAGE_KEY = VIEW_PREFERENCE_KEYS.leadMagnets;

export function LeadMagnetsList({
  leadMagnets,
  initialView = "grid",
}: {
  leadMagnets: LeadMagnetRow[];
  initialView?: CollectionViewMode;
}) {
  const router = useRouter();
  const toast = useToast();

  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    editId: editMagnetId,
    setEditId: setEditMagnetId,
    deletingId,
    setDeletingId,
    view,
    handleViewChange,
    counts,
    filtered,
    pendingReorders,
    selected,
    setSelected,
    selectedIds,
    allSelected,
    toggleSelected,
    handleToggleActive: handleToggle,
    handleDelete,
    handleBulkDelete,
    saveOrder,
    handleMove,
    isEmptyCollection,
    isEmptyFiltered,
  } = useCollectionManager({
    items: leadMagnets,
    initialView,
    viewStorageKey: VIEW_STORAGE_KEY,
    matchesSearch: (magnet, query) => magnet.title.toLowerCase().includes(query),
    actions: {
      toggleActive: toggleLeadMagnetActive,
      remove: deleteLeadMagnet,
      removeMany: deleteLeadMagnets,
      reorder: reorderLeadMagnets,
    },
    labels: { singular: "lead magnet", plural: "lead magnets" },
  });

  return (
    <div className="flex flex-col gap-5">
      <CollectionToolbar
        counts={counts}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        pendingReorders={pendingReorders}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search lead magnets"
        view={view}
        onViewChange={handleViewChange}
      />

      {selectedIds.length > 0 && (
        <BulkDeleteBar
          count={selectedIds.length}
          noun="lead magnet"
          allSelected={allSelected}
          onToggleAll={() =>
            setSelected(allSelected ? new Set() : new Set(filtered.map((magnet) => magnet.id)))
          }
          onClear={() => setSelected(new Set())}
          onDelete={() => handleBulkDelete(selectedIds)}
        />
      )}

      {view === "grid" && !isEmptyCollection && !isEmptyFiltered && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((magnet) => (
            <MagnetCard
              key={magnet.id}
              magnet={magnet}
              selected={selected.has(magnet.id)}
              onToggleSelected={() => toggleSelected(magnet.id)}
              confirmingDelete={deletingId === magnet.id}
              onAskDelete={() => setDeletingId(magnet.id)}
              onCancelDelete={() => setDeletingId(null)}
              onConfirmDelete={() => handleDelete(magnet.id, magnet.title)}
              onEdit={() => setEditMagnetId(magnet.id)}
              onToggleActive={() => handleToggle(magnet.id, magnet.title, !magnet.is_active)}
              onMoveUp={() => handleMove(magnet.id, "up")}
              onMoveDown={() => handleMove(magnet.id, "down")}
            />
          ))}
        </div>
      )}

      {view === "list" && !isEmptyCollection && !isEmptyFiltered && (
        <SortableList
          items={filtered.map((magnet) => magnet.id)}
          disabled={Boolean(search || statusFilter !== "all")}
          onReorder={saveOrder}
        >
          {filtered.map((magnet) => (
            <SortableItem
              key={magnet.id}
              id={magnet.id}
              disabled={Boolean(search || statusFilter !== "all")}
            >
              {(sortable) => (
                <MagnetRow
                  magnet={magnet}
                  selected={selected.has(magnet.id)}
                  onToggleSelected={() => toggleSelected(magnet.id)}
                  draggable={!search && statusFilter === "all"}
                  sortable={sortable}
                  confirmingDelete={deletingId === magnet.id}
                  onAskDelete={() => setDeletingId(magnet.id)}
                  onCancelDelete={() => setDeletingId(null)}
                  onConfirmDelete={() => handleDelete(magnet.id, magnet.title)}
                  onEdit={() => setEditMagnetId(magnet.id)}
                  onToggleActive={() => handleToggle(magnet.id, magnet.title, !magnet.is_active)}
                  onMoveUp={() => handleMove(magnet.id, "up")}
                  onMoveDown={() => handleMove(magnet.id, "down")}
                />
              )}
            </SortableItem>
          ))}
        </SortableList>
      )}

      {(isEmptyCollection || isEmptyFiltered) && (
        <div className="flex flex-col items-center gap-4 rounded-[36px] border-[1.5px] border-dashed border-[var(--secondary-border)] bg-[var(--secondary-faint-bg)] px-7 py-14 text-center">
          <span className="animate-float flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-[var(--violet)] text-white">
            <GiftIcon className="h-[34px] w-[34px]" />
          </span>
          <h3 className={`m-0 ${displayFont} text-[28px] font-extrabold tracking-[-0.03em]`}>
            {isEmptyCollection ? "No lead magnets yet" : "No lead magnets found"}
          </h3>
          <p className="m-0 max-w-[380px] text-[var(--muted)]">
            {isEmptyCollection
              ? "Offer a PDF, ebook, template, or guide to grow your email list."
              : "Try a different search term or status filter."}
          </p>
          {isEmptyCollection && (
            <NewLeadMagnetButton className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full border-0 bg-[var(--accent)] px-7 font-bold text-white">
              <PlusIcon className="h-[18px] w-[18px]" />
              Add your first lead magnet
            </NewLeadMagnetButton>
          )}
        </div>
      )}

      {editMagnetId && (
        <LeadMagnetFormModal
          leadMagnetId={editMagnetId}
          onClose={() => setEditMagnetId(null)}
          onSaved={() => {
            setEditMagnetId(null);
            toast.success("Lead magnet updated.");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function Tile({
  id,
  coverUrl,
  className,
}: {
  id: string;
  coverUrl: string | null;
  className: string;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden text-white/90 ${className}`}
      style={{ background: linkInBioGradientFor(id) }}
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
        <img src={coverUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <DocumentIcon className="h-7 w-7" />
      )}
    </span>
  );
}

function LeadCountLink({ id, leadCount }: { id: string; leadCount: number }) {
  return (
    <Link
      href={`/dashboard/lead-magnets/${id}/leads`}
      className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--tint2)] px-2.5 py-1 text-xs font-bold text-[#3B3560] hover:underline"
    >
      {leadCount} {leadCount === 1 ? "lead" : "leads"}
    </Link>
  );
}

function MagnetCard({
  magnet,
  selected,
  onToggleSelected,
  confirmingDelete,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onEdit,
  onToggleActive,
  onMoveUp,
  onMoveDown,
}: {
  magnet: LeadMagnetRow;
  selected: boolean;
  onToggleSelected: () => void;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  return (
    <div className="flex flex-col gap-3.5 rounded-[30px] border-[1.5px] border-[var(--line)] bg-white p-3.5 transition-[transform,box-shadow,border-color] hover:-translate-y-1 hover:border-[var(--secondary-border)]">
      <Tile id={magnet.id} coverUrl={magnet.cover_url} className="h-[120px] w-full rounded-[22px]" />

      <div className="flex flex-col gap-2.5 px-1.5">
        <h3 className="m-0 [overflow-wrap:anywhere] text-[20px] leading-[1.15] font-extrabold tracking-[-0.02em]">
          {magnet.title}
        </h3>
        <p className="m-0 truncate text-sm text-[var(--muted)]">{magnet.file_name ?? "File"}</p>
        <LeadCountLink id={magnet.id} leadCount={magnet.leadCount} />
        <div className="flex items-center justify-between gap-2.5">
          <span className="flex items-center gap-3">
            <SelectBox checked={selected} label={`Select ${magnet.title}`} onChange={onToggleSelected} />
            <StatusBadgePill isActive={magnet.is_active} />
          </span>
          <form action={onToggleActive}>
            <ActiveToggle
              isActive={magnet.is_active}
              label={magnet.is_active ? "Hide this lead magnet" : "Show this lead magnet"}
            />
          </form>
        </div>
      </div>

      {confirmingDelete ? (
        <DeleteConfirmBar
          label={`Delete "${magnet.title}"?`}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      ) : (
        <div className="flex items-center gap-2 border-t border-[var(--line)] px-1.5 pt-3">
          <IconCircleButton label="Edit lead magnet" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <IconCircleButton label="Delete lead magnet" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <span className="flex-1" />
          <LinkInBioRowMenu items={[{ label: "Move up", onSelect: onMoveUp }, { label: "Move down", onSelect: onMoveDown }]} />
        </div>
      )}
    </div>
  );
}

function MagnetRow({
  magnet,
  selected,
  onToggleSelected,
  draggable,
  sortable,
  confirmingDelete,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onEdit,
  onToggleActive,
  onMoveUp,
  onMoveDown,
}: {
  magnet: LeadMagnetRow;
  selected: boolean;
  onToggleSelected: () => void;
  draggable: boolean;
  sortable: SortableItemRenderProps;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  return (
    <div
      ref={sortable.setNodeRef}
      style={sortable.style}
      className={`flex flex-wrap items-center gap-3 rounded-[24px] border-[1.5px] border-[var(--line)] bg-white p-3 pr-4.5 transition-[box-shadow,border-color,opacity] hover:border-[var(--secondary-border)] ${
        sortable.isDragging ? "opacity-60 shadow-lg" : ""
      }`}
    >
      <SelectBox checked={selected} label={`Select ${magnet.title}`} onChange={onToggleSelected} />

      {draggable && (
        <button
          ref={sortable.setHandleRef}
          {...sortable.handleProps}
          aria-label={`Reorder ${magnet.title}`}
          className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-[#B9B4C7] hover:text-[var(--ink)] active:cursor-grabbing"
        >
          <GripIcon className="h-4 w-4" />
        </button>
      )}

      <Tile id={magnet.id} coverUrl={magnet.cover_url} className="h-[60px] w-[60px] rounded-[18px]" />

      <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
        <span className="[overflow-wrap:anywhere] text-[17px] font-bold">{magnet.title}</span>
        <span className="truncate text-sm text-[var(--muted)]">{magnet.file_name ?? "File"}</span>
      </div>

      <LeadCountLink id={magnet.id} leadCount={magnet.leadCount} />
      <StatusBadgePill isActive={magnet.is_active} />

      <form action={onToggleActive}>
        <ActiveToggle
          isActive={magnet.is_active}
          label={magnet.is_active ? "Hide this lead magnet" : "Show this lead magnet"}
        />
      </form>

      {confirmingDelete ? (
        <DeleteConfirmBar label="Delete?" onCancel={onCancelDelete} onConfirm={onConfirmDelete} compact />
      ) : (
        <div className="flex items-center gap-2">
          <IconCircleButton label="Edit lead magnet" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <IconCircleButton label="Delete lead magnet" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <LinkInBioRowMenu items={[{ label: "Move up", onSelect: onMoveUp }, { label: "Move down", onSelect: onMoveDown }]} />
        </div>
      )}
    </div>
  );
}
