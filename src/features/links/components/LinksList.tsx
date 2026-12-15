"use client";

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
  GripIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
} from "@/components/icons";
import { deleteLink, deleteLinks, reorderLinks, toggleLinkActive } from "@/features/links/actions";
import { useCollectionManager, type CollectionViewMode } from "@/lib/hooks/useCollectionManager";
import { resolveLinkVisual } from "@/features/links/linkTypeIcons";
import { displayFont } from "@/lib/linkInBioTheme";
import { LinkFormModal } from "@/features/links/components/LinkFormModal";
import { NewLinkButton } from "@/features/links/components/NewLinkButton";
import type { ProfileLink } from "@/types";
import { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

const VIEW_STORAGE_KEY = VIEW_PREFERENCE_KEYS.links;

function FeaturedBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--warning-tint)] px-2.5 py-1 text-[11px] font-bold text-[var(--warning-text)]">
      <StarIcon className="h-3 w-3" />
      Featured
    </span>
  );
}

export function LinksList({
  links,
  brandColor,
  initialView = "grid",
}: {
  links: ProfileLink[];
  brandColor: string;
  initialView?: CollectionViewMode;
}) {
  const toast = useToast();
  const router = useRouter();

  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    editId: editLinkId,
    setEditId: setEditLinkId,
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
    items: links,
    initialView,
    viewStorageKey: VIEW_STORAGE_KEY,
    matchesSearch: (link, query) => `${link.title} ${link.url}`.toLowerCase().includes(query),
    actions: {
      toggleActive: toggleLinkActive,
      remove: deleteLink,
      removeMany: deleteLinks,
      reorder: reorderLinks,
    },
    labels: { singular: "link", plural: "links" },
  });

  function handleCopy(url: string) {
    navigator.clipboard.writeText(url);
    toast.info("URL copied.");
  }

  return (
    <div className="flex flex-col gap-5">
      <CollectionToolbar
        counts={counts}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        pendingReorders={pendingReorders}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search links"
        view={view}
        onViewChange={handleViewChange}
      />

      {selectedIds.length > 0 && (
        <BulkDeleteBar
          count={selectedIds.length}
          noun="link"
          allSelected={allSelected}
          onToggleAll={() =>
            setSelected(allSelected ? new Set() : new Set(filtered.map((link) => link.id)))
          }
          onClear={() => setSelected(new Set())}
          onDelete={() => handleBulkDelete(selectedIds)}
        />
      )}

      {view === "grid" && !isEmptyCollection && !isEmptyFiltered && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((link) => (
            <LinkCard
              key={link.id}
              link={link}
              brandColor={brandColor}
              selected={selected.has(link.id)}
              onToggleSelected={() => toggleSelected(link.id)}
              confirmingDelete={deletingId === link.id}
              onAskDelete={() => setDeletingId(link.id)}
              onCancelDelete={() => setDeletingId(null)}
              onConfirmDelete={() => handleDelete(link.id, link.title)}
              onEdit={() => setEditLinkId(link.id)}
              onToggleActive={() => handleToggle(link.id, link.title, !link.is_active)}
              onMoveUp={() => handleMove(link.id, "up")}
              onMoveDown={() => handleMove(link.id, "down")}
              onCopy={() => handleCopy(link.url)}
            />
          ))}
        </div>
      )}

      {view === "list" && !isEmptyCollection && !isEmptyFiltered && (
        <SortableList
          items={filtered.map((link) => link.id)}
          disabled={Boolean(search || statusFilter !== "all")}
          onReorder={saveOrder}
        >
          {filtered.map((link) => (
            <SortableItem
              key={link.id}
              id={link.id}
              disabled={Boolean(search || statusFilter !== "all")}
            >
              {(sortable) => (
                <LinkRow
                  link={link}
                  brandColor={brandColor}
                  selected={selected.has(link.id)}
                  onToggleSelected={() => toggleSelected(link.id)}
                  draggable={!search && statusFilter === "all"}
                  sortable={sortable}
                  confirmingDelete={deletingId === link.id}
                  onAskDelete={() => setDeletingId(link.id)}
                  onCancelDelete={() => setDeletingId(null)}
                  onConfirmDelete={() => handleDelete(link.id, link.title)}
                  onEdit={() => setEditLinkId(link.id)}
                  onToggleActive={() => handleToggle(link.id, link.title, !link.is_active)}
                  onMoveUp={() => handleMove(link.id, "up")}
                  onMoveDown={() => handleMove(link.id, "down")}
                  onCopy={() => handleCopy(link.url)}
                />
              )}
            </SortableItem>
          ))}
        </SortableList>
      )}

      {(isEmptyCollection || isEmptyFiltered) && (
        <div className="flex flex-col items-center gap-4 rounded-[36px] border-[1.5px] border-dashed border-[var(--secondary-border)] bg-[var(--secondary-faint-bg)] px-7 py-14 text-center">
          <span className="animate-float flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-[var(--violet)] text-white">
            <LinkIcon className="h-[34px] w-[34px]" />
          </span>
          <h3 className={`m-0 ${displayFont} text-[28px] font-extrabold tracking-[-0.03em]`}>
            {isEmptyCollection ? "No links yet" : "No links found"}
          </h3>
          <p className="m-0 max-w-[380px] text-[var(--muted)]">
            {isEmptyCollection
              ? "Add a website, YouTube channel, blog, product, or custom page to your profile."
              : "Try a different search term or status filter."}
          </p>
          {isEmptyCollection && (
            <NewLinkButton className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full border-0 bg-[var(--accent)] px-7 font-bold text-white">
              <PlusIcon className="h-[18px] w-[18px]" />
              Add your first link
            </NewLinkButton>
          )}
        </div>
      )}

      {editLinkId && (
        <LinkFormModal
          linkId={editLinkId}
          onClose={() => setEditLinkId(null)}
          onSaved={() => {
            setEditLinkId(null);
            toast.success("Link updated.");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function LinkThumb({
  link,
  brandColor,
  className,
}: {
  link: ProfileLink;
  brandColor: string;
  className: string;
}) {
  const { customImageUrl, Icon, background } = resolveLinkVisual(link, brandColor);
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden text-white ${className}`}
      style={{ background }}
    >
      {customImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
        <img src={customImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Icon className="h-5 w-5" />
      )}
    </span>
  );
}

function LinkCard({
  link,
  brandColor,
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
  onCopy,
}: {
  link: ProfileLink;
  brandColor: string;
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
  onCopy: () => void;
}) {
  return (
    <div className="flex flex-col gap-3.5 rounded-[30px] border-[1.5px] border-[var(--line)] bg-white p-3.5 transition-[transform,box-shadow,border-color] hover:-translate-y-1 hover:border-[var(--secondary-border)]">
      <div className="flex items-center gap-3.5 px-1.5 pt-1.5">
        <LinkThumb link={link} brandColor={brandColor} className="h-[46px] w-[46px] rounded-2xl" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="m-0 truncate text-[17px] leading-tight font-extrabold tracking-[-0.01em]">
              {link.title}
            </h3>
            {link.is_featured && <FeaturedBadge />}
          </div>
          <p className="m-0 truncate text-xs text-[var(--muted)]">{link.url}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2.5 px-1.5">
        <span className="flex items-center gap-3">
          <SelectBox checked={selected} label={`Select ${link.title}`} onChange={onToggleSelected} />
          <StatusBadgePill isActive={link.is_active} />
        </span>
        <form action={onToggleActive}>
          <ActiveToggle
            isActive={link.is_active}
            label={link.is_active ? "Hide this link" : "Show this link"}
          />
        </form>
      </div>

      {confirmingDelete ? (
        <DeleteConfirmBar
          label={`Delete "${link.title}"?`}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      ) : (
        <div className="flex items-center gap-2 border-t border-[var(--line)] px-1.5 pt-3">
          <IconCircleButton label="Edit link" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <IconCircleButton label="Delete link" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <span className="flex-1" />
          <LinkInBioRowMenu
            items={[
              { label: "Move up", onSelect: onMoveUp },
              { label: "Move down", onSelect: onMoveDown },
              { label: "Copy URL", onSelect: onCopy },
            ]}
          />
        </div>
      )}
    </div>
  );
}

function LinkRow({
  link,
  brandColor,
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
  onCopy,
}: {
  link: ProfileLink;
  brandColor: string;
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
  onCopy: () => void;
}) {
  return (
    <div
      ref={sortable.setNodeRef}
      style={sortable.style}
      className={`flex flex-wrap items-center gap-3 rounded-[24px] border-[1.5px] border-[var(--line)] bg-white p-3 pr-4.5 transition-[box-shadow,border-color,opacity] hover:border-[var(--secondary-border)] ${
        sortable.isDragging ? "opacity-60 shadow-lg" : ""
      }`}
    >
      <SelectBox checked={selected} label={`Select ${link.title}`} onChange={onToggleSelected} />

      {draggable && (
        <button
          ref={sortable.setHandleRef}
          {...sortable.handleProps}
          aria-label={`Reorder ${link.title}`}
          className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-[#B9B4C7] hover:text-[var(--ink)] active:cursor-grabbing"
        >
          <GripIcon className="h-4 w-4" />
        </button>
      )}

      <LinkThumb link={link} brandColor={brandColor} className="h-[46px] w-[46px] rounded-2xl" />

      <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-[17px] font-bold">{link.title}</span>
          {link.is_featured && <FeaturedBadge />}
        </div>
        <span className="truncate text-sm text-[var(--muted)]">{link.url}</span>
      </div>

      <StatusBadgePill isActive={link.is_active} />

      <form action={onToggleActive}>
        <ActiveToggle isActive={link.is_active} label={link.is_active ? "Hide this link" : "Show this link"} />
      </form>

      {confirmingDelete ? (
        <DeleteConfirmBar label="Delete?" onCancel={onCancelDelete} onConfirm={onConfirmDelete} compact />
      ) : (
        <div className="flex items-center gap-2">
          <IconCircleButton label="Edit link" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <IconCircleButton label="Delete link" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <LinkInBioRowMenu
            items={[
              { label: "Move up", onSelect: onMoveUp },
              { label: "Move down", onSelect: onMoveDown },
              { label: "Copy URL", onSelect: onCopy },
            ]}
          />
        </div>
      )}
    </div>
  );
}
