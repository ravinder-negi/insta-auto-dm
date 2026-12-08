"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useBilling } from "@/components/billing/BillingProvider";
import { useToast } from "@/components/ui/Toast";
import { LinkInBioRowMenu } from "@/components/ui/LinkInBioRowMenu";
import {
  ActiveToggle,
  BulkDeleteBar,
  DeleteConfirmBar,
  IconCircleButton,
  SelectBox,
  StatusBadgePill,
  StatusChip,
} from "@/components/ui/LinkInBioCollection";
import {
  GridIcon,
  GripIcon,
  ListIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  StarIcon,
  TrashIcon,
} from "@/components/icons";
import {
  deleteProduct,
  deleteProducts,
  reorderProducts,
  toggleProductActive,
  toggleProductFeatured,
  toggleProductSoldOut,
} from "@/features/products/actions";
import { formatProductPrice, getDiscountPercent } from "@/features/products/pricing";
import { displayFont, linkInBioGradientFor } from "@/lib/linkInBioTheme";
import { NewProductButton } from "./NewProductButton";
import { ProductFormModal } from "./ProductFormModal";
import type { Product } from "@/types";
import { saveViewPreference } from "@/lib/viewPreference/client";
import { VIEW_PREFERENCE_KEYS } from "@/lib/viewPreference/keys";

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

type ViewMode = "grid" | "list";
type StatusFilter = "all" | "active" | "hidden";

const VIEW_STORAGE_KEY = VIEW_PREFERENCE_KEYS.products;

function formatWeeklyClicks(count: number) {
  return `${count} ${count === 1 ? "click" : "clicks"} this week`;
}

export function ProductsList({
  products,
  initialView = "grid",
  weeklyClicks = {},
}: {
  products: Product[];
  initialView?: ViewMode;
  weeklyClicks?: Record<string, number>;
}) {
  const toast = useToast();
  const router = useRouter();
  const { currentPlan, openPlanModal } = useBilling();
  const allowFeatured = currentPlan ? Boolean(currentPlan.limits.allow_product_featured) : true;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [pendingReorders, setPendingReorders] = useState(0);
  const reorderQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [view, setView] = useState<ViewMode>(initialView);
  const [selected, setSelected] = useState<Set<string>>(new Set());


  function handleViewChange(next: ViewMode) {
    setView(next);
    saveViewPreference(VIEW_STORAGE_KEY, next);
  }

  const order = useMemo(() => {
    if (!localOrder) return products;
    const byId = new Map(products.map((product) => [product.id, product]));
    const reordered = localOrder
      .map((id) => byId.get(id))
      .filter((product): product is Product => Boolean(product));
    const missing = products.filter((product) => !localOrder.includes(product.id));
    return [...reordered, ...missing];
  }, [products, localOrder]);

  const counts = useMemo(
    () => ({
      all: order.length,
      active: order.filter((product) => product.is_active).length,
      hidden: order.filter((product) => !product.is_active).length,
    }),
    [order]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return order.filter((product) => {
      if (statusFilter === "active" && !product.is_active) return false;
      if (statusFilter === "hidden" && product.is_active) return false;
      if (!query) return true;
      return product.name.toLowerCase().includes(query);
    });
  }, [order, search, statusFilter]);

  async function handleToggleActive(id: string, name: string, nextActive: boolean) {
    try {
      await toggleProductActive(id, nextActive);
      toast.success(`"${name}" ${nextActive ? "shown" : "hidden"} on your profile.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update product."));
    }
  }

  async function handleToggleSoldOut(id: string, name: string, nextSoldOut: boolean) {
    try {
      await toggleProductSoldOut(id, nextSoldOut);
      toast.success(`"${name}" marked as ${nextSoldOut ? "sold out" : "in stock"}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update product."));
    }
  }

  async function handleToggleFeatured(id: string, name: string, nextFeatured: boolean) {
    if (nextFeatured && !allowFeatured) {
      toast.info(
        `Featured product badges are not included in the ${currentPlan?.name ?? "Free"} plan.`
      );
      openPlanModal();
      return;
    }
    try {
      await toggleProductFeatured(id, nextFeatured);
      toast.success(`"${name}" ${nextFeatured ? "featured" : "unfeatured"}.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update product."));
    }
  }

  async function handleDelete(id: string, name: string) {
    setDeletingId(null);
    try {
      await deleteProduct(id);
      toast.success(`"${name}" deleted.`);
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete product."));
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
      await deleteProducts(ids);
      toast.success(`${ids.length} product${ids.length === 1 ? "" : "s"} deleted.`);
      setSelected(new Set());
    } catch (err) {
      toast.error(errorMessage(err, "Failed to delete products."));
    }
  }

  // Move up/down goes through the same local-order + queued save as drag and
  // drop. It used to swap positions on the server only, which the list never
  // showed once a drag had set localOrder.
  function handleMove(id: string, direction: "up" | "down") {
    const index = order.findIndex((product) => product.id === id);
    const neighbor = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || neighbor < 0 || neighbor >= order.length) return;

    const nextIds = order.map((product) => product.id);
    [nextIds[index], nextIds[neighbor]] = [nextIds[neighbor], nextIds[index]];
    saveOrder(nextIds);
  }

  function handleDrop(targetId: string) {
    if (!draggingId || draggingId === targetId) return;

    const fromIndex = order.findIndex((product) => product.id === draggingId);
    const toIndex = order.findIndex((product) => product.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const next = [...order];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setDraggingId(null);
    saveOrder(next.map((product) => product.id));
  }

  function saveOrder(nextIds: string[]) {
    const previousIds = order.map((product) => product.id);
    setLocalOrder(nextIds);

    setPendingReorders((count) => count + 1);
    reorderQueueRef.current = reorderQueueRef.current
      .catch(() => {})
      .then(() => reorderProducts(nextIds))
      .catch((err) => {
        toast.error(errorMessage(err, "Failed to reorder product."));
        setLocalOrder(previousIds);
      })
      .finally(() => setPendingReorders((count) => count - 1));
  }

  // Only products still on the page count — a filter change or a delete
  // elsewhere can leave stale ids in the set.
  const selectedIds = filtered.filter((product) => selected.has(product.id)).map((product) => product.id);
  const allSelected = filtered.length > 0 && selectedIds.length === filtered.length;

  const isEmptyCollection = products.length === 0;
  const isEmptyFiltered = !isEmptyCollection && filtered.length === 0;

  return (
    <div className="flex flex-col gap-5">
      {/* chips + toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2.5">
          <StatusChip
            label="All"
            dot="var(--neutral-dot)"
            count={counts.all}
            active={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          />
          <StatusChip
            label="Active"
            dot="var(--success)"
            count={counts.active}
            active={statusFilter === "active"}
            onClick={() => setStatusFilter("active")}
          />
          <StatusChip
            label="Hidden"
            dot="var(--neutral-dot)"
            count={counts.hidden}
            active={statusFilter === "hidden"}
            onClick={() => setStatusFilter("hidden")}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {pendingReorders > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--muted)]" />
              Saving order…
            </span>
          )}
          <div className="focus-within:border-[var(--accent)] focus-within:ring-4 focus-within:ring-[var(--accent)]/15 flex min-w-[200px] items-center gap-2.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4 transition-colors">
            <SearchIcon className="h-[18px] w-[18px] shrink-0 text-[var(--muted)]" />
            <input
              type="search"
              aria-label="Search products"
              placeholder="Search products"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-h-[46px] w-full border-0 bg-transparent outline-none placeholder:text-[var(--muted)]"
            />
          </div>
          <div className="inline-flex rounded-full border-[1.5px] border-[var(--line)] bg-white p-1">
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={view === "grid"}
              onClick={() => handleViewChange("grid")}
              className={`flex h-[38px] w-[42px] items-center justify-center rounded-full transition-colors ${
                view === "grid" ? "bg-[var(--ink)] text-white" : "text-[var(--ink)]"
              }`}
            >
              <GridIcon className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={view === "list"}
              onClick={() => handleViewChange("list")}
              className={`flex h-[38px] w-[42px] items-center justify-center rounded-full transition-colors ${
                view === "list" ? "bg-[var(--ink)] text-white" : "text-[var(--ink)]"
              }`}
            >
              <ListIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <BulkDeleteBar
          count={selectedIds.length}
          noun="product"
          allSelected={allSelected}
          onToggleAll={() =>
            setSelected(allSelected ? new Set() : new Set(filtered.map((product) => product.id)))
          }
          onClear={() => setSelected(new Set())}
          onDelete={() => handleBulkDelete(selectedIds)}
        />
      )}

      {view === "grid" && !isEmptyCollection && !isEmptyFiltered && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              weeklyClickCount={weeklyClicks[product.id] ?? 0}
              selected={selected.has(product.id)}
              onToggleSelected={() => toggleSelected(product.id)}
              confirmingDelete={deletingId === product.id}
              onAskDelete={() => setDeletingId(product.id)}
              onCancelDelete={() => setDeletingId(null)}
              onConfirmDelete={() => handleDelete(product.id, product.name)}
              onEdit={() => setEditProductId(product.id)}
              onToggleActive={() => handleToggleActive(product.id, product.name, !product.is_active)}
              onToggleSoldOut={() => handleToggleSoldOut(product.id, product.name, !product.is_sold_out)}
              allowFeatured={allowFeatured}
              onToggleFeatured={() =>
                handleToggleFeatured(product.id, product.name, !product.is_featured)
              }
              onMoveUp={() => handleMove(product.id, "up")}
              onMoveDown={() => handleMove(product.id, "down")}
            />
          ))}
        </div>
      )}

      {view === "list" && !isEmptyCollection && !isEmptyFiltered && (
        <div className="flex flex-col gap-3">
          {filtered.map((product) => (
            <ProductRow
              key={product.id}
              product={product}
              weeklyClickCount={weeklyClicks[product.id] ?? 0}
              selected={selected.has(product.id)}
              onToggleSelected={() => toggleSelected(product.id)}
              draggable={!search && statusFilter === "all"}
              dragging={draggingId === product.id}
              onDragStart={() => setDraggingId(product.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => handleDrop(product.id)}
              onDragEnd={() => setDraggingId(null)}
              confirmingDelete={deletingId === product.id}
              onAskDelete={() => setDeletingId(product.id)}
              onCancelDelete={() => setDeletingId(null)}
              onConfirmDelete={() => handleDelete(product.id, product.name)}
              onEdit={() => setEditProductId(product.id)}
              onToggleActive={() => handleToggleActive(product.id, product.name, !product.is_active)}
              onToggleSoldOut={() => handleToggleSoldOut(product.id, product.name, !product.is_sold_out)}
              allowFeatured={allowFeatured}
              onToggleFeatured={() =>
                handleToggleFeatured(product.id, product.name, !product.is_featured)
              }
              onMoveUp={() => handleMove(product.id, "up")}
              onMoveDown={() => handleMove(product.id, "down")}
            />
          ))}
        </div>
      )}

      {(isEmptyCollection || isEmptyFiltered) && (
        <div className="flex flex-col items-center gap-4 rounded-[36px] border-[1.5px] border-dashed border-[var(--secondary-border)] bg-[var(--secondary-faint-bg)] px-7 py-14 text-center">
          <span className="animate-float flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-[var(--violet)] text-white">
            <ShoppingBagIcon className="h-[34px] w-[34px]" />
          </span>
          <h3 className={`m-0 ${displayFont} text-[28px] font-extrabold tracking-[-0.03em]`}>
            {isEmptyCollection ? "No products yet" : "No products found"}
          </h3>
          <p className="m-0 max-w-[380px] text-[var(--muted)]">
            {isEmptyCollection
              ? "Showcase products, resources, or offers on your public profile."
              : "Try a different search term or status filter."}
          </p>
          {isEmptyCollection && (
            <NewProductButton className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-full border-0 bg-[var(--accent)] px-7 font-bold text-white">
              <PlusIcon className="h-[18px] w-[18px]" />
              Add product
            </NewProductButton>
          )}
        </div>
      )}

      {editProductId && (
        <ProductFormModal
          productId={editProductId}
          onClose={() => setEditProductId(null)}
          onSaved={() => {
            setEditProductId(null);
            toast.success("Product updated.");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function Thumb({
  product,
  className,
  children,
}: {
  product: Product;
  className: string;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden text-white/90 ${className}`}
      style={{ background: linkInBioGradientFor(product.id) }}
    >
      {product.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
        <img src={product.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <ShoppingBagIcon className="h-7 w-7" />
      )}
      {children}
    </span>
  );
}

function FeaturedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#3B3560] ${className}`}
    >
      <StarIcon className="h-3 w-3 text-[var(--violet)]" />
      Featured
    </span>
  );
}

function ProductCard({
  product,
  weeklyClickCount,
  selected,
  onToggleSelected,
  confirmingDelete,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onEdit,
  onToggleActive,
  onToggleSoldOut,
  allowFeatured,
  onToggleFeatured,
  onMoveUp,
  onMoveDown,
}: {
  product: Product;
  weeklyClickCount: number;
  selected: boolean;
  onToggleSelected: () => void;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
  onToggleSoldOut: () => void;
  allowFeatured: boolean;
  onToggleFeatured: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const priceLabel = formatProductPrice(product.price, product.currency);
  const discountPercent = getDiscountPercent(product.price, product.compare_at_price);
  const compareAtLabel =
    discountPercent !== null ? formatProductPrice(product.compare_at_price, product.currency) : null;

  return (
    <div className="flex flex-col gap-3.5 rounded-[30px] border-[1.5px] border-[var(--line)] bg-white p-3.5 transition-[transform,box-shadow,border-color] hover:-translate-y-1 hover:border-[var(--secondary-border)]">
      <Thumb product={product} className="h-[170px] w-full rounded-[22px]">
        {product.is_featured && <FeaturedBadge className="absolute top-3 left-3" />}
        {discountPercent !== null && (
          <span className="absolute top-3 right-3 rounded-full bg-[var(--success)] px-2.5 py-1 text-xs font-extrabold text-white">
            {discountPercent}% OFF
          </span>
        )}
        <span className="absolute bottom-3 left-3 flex w-fit items-center gap-2 rounded-full bg-[var(--ink)] px-3.5 py-1 font-extrabold text-white">
          <span>{priceLabel ?? "No price"}</span>
          {compareAtLabel && (
            <span className="text-xs font-semibold text-white/65 line-through">{compareAtLabel}</span>
          )}
        </span>
      </Thumb>

      <div className="flex flex-col gap-2.5 px-1.5">
        <div className="flex flex-col gap-1">
          <h3 className="m-0 [overflow-wrap:anywhere] text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
            {product.name}
          </h3>
          <p className="m-0 text-xs font-semibold text-[var(--muted)]">
            {formatWeeklyClicks(weeklyClickCount)}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2.5">
          <span className="flex flex-wrap items-center gap-2">
            <SelectBox checked={selected} label={`Select ${product.name}`} onChange={onToggleSelected} />
            <StatusBadgePill isActive={product.is_active} />
            {product.is_sold_out && (
              <span className="rounded-full bg-[var(--danger-tint)] px-2.5 py-0.5 text-xs font-bold text-[var(--danger-strong)]">
                Sold out
              </span>
            )}
          </span>
          <form action={onToggleActive}>
            <ActiveToggle
              isActive={product.is_active}
              label={product.is_active ? "Hide this product" : "Show this product"}
            />
          </form>
        </div>
      </div>

      {confirmingDelete ? (
        <DeleteConfirmBar
          label={`Delete "${product.name}"?`}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      ) : (
        <div className="flex items-center gap-2 border-t border-[var(--line)] px-1.5 pt-3">
          <IconCircleButton label="Edit product" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          {allowFeatured || product.is_featured ? (
            <IconCircleButton
              label={product.is_featured ? "Unfeature product" : "Feature product"}
              onClick={onToggleFeatured}
              tone="star"
            >
              <StarIcon className={`h-[17px] w-[17px] ${product.is_featured ? "" : "opacity-40"}`} />
            </IconCircleButton>
          ) : (
            <button
              type="button"
              onClick={onToggleFeatured}
              aria-label="Feature product (Pro)"
              title="Upgrade to Pro to feature products"
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100"
            >
              <StarIcon className="h-3.5 w-3.5" />
              <LockIcon className="h-2.5 w-2.5" />
              <span>Pro</span>
            </button>
          )}
          <IconCircleButton label="Delete product" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <span className="flex-1" />
          <LinkInBioRowMenu
            items={[
              {
                label: product.is_sold_out ? "Mark in stock" : "Mark sold out",
                onSelect: onToggleSoldOut,
              },
              { label: "Move up", onSelect: onMoveUp },
              { label: "Move down", onSelect: onMoveDown },
            ]}
          />
        </div>
      )}
    </div>
  );
}

function ProductRow({
  product,
  weeklyClickCount,
  selected,
  onToggleSelected,
  draggable,
  dragging,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  confirmingDelete,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onEdit,
  onToggleActive,
  onToggleSoldOut,
  allowFeatured,
  onToggleFeatured,
  onMoveUp,
  onMoveDown,
}: {
  product: Product;
  weeklyClickCount: number;
  selected: boolean;
  onToggleSelected: () => void;
  draggable: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragOver: (event: React.DragEvent) => void;
  onDrop: () => void;
  onDragEnd: () => void;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onEdit: () => void;
  onToggleActive: () => void;
  onToggleSoldOut: () => void;
  allowFeatured: boolean;
  onToggleFeatured: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const priceLabel = formatProductPrice(product.price, product.currency);
  const discountPercent = getDiscountPercent(product.price, product.compare_at_price);
  const compareAtLabel =
    discountPercent !== null ? formatProductPrice(product.compare_at_price, product.currency) : null;

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`flex flex-wrap items-center gap-3 rounded-[24px] border-[1.5px] border-[var(--line)] bg-white p-3 pr-4.5 transition-[box-shadow,border-color,opacity] hover:border-[var(--secondary-border)] ${
        dragging ? "opacity-40" : ""
      }`}
    >
      <SelectBox checked={selected} label={`Select ${product.name}`} onChange={onToggleSelected} />

      {draggable && (
        <span className="hidden h-8 w-5 shrink-0 cursor-grab items-center justify-center text-[#B9B4C7] active:cursor-grabbing sm:flex" aria-hidden="true">
          <GripIcon className="h-4 w-4" />
        </span>
      )}

      <Thumb product={product} className="h-[60px] w-[60px] rounded-[18px]" />

      <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="[overflow-wrap:anywhere] text-[17px] font-bold">{product.name}</span>
          {product.is_featured && <FeaturedBadge />}
          {product.is_sold_out && (
            <span className="rounded-full bg-[var(--danger-tint)] px-2.5 py-0.5 text-xs font-bold text-[var(--danger-strong)]">
              Sold out
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${displayFont} text-[16px] font-extrabold text-[var(--muted)]`}>
            {priceLabel ?? "No price"}
          </span>
          {compareAtLabel && (
            <span className="text-sm font-semibold text-[var(--muted)]/70 line-through">
              {compareAtLabel}
            </span>
          )}
          {discountPercent !== null && (
            <span className="rounded-full bg-[var(--success)]/15 px-2.5 py-0.5 text-xs font-extrabold text-[var(--success)]">
              {discountPercent}% OFF
            </span>
          )}
          <span className="text-xs font-semibold text-[var(--muted)]">
            · {formatWeeklyClicks(weeklyClickCount)}
          </span>
        </div>
      </div>

      <StatusBadgePill isActive={product.is_active} />

      <form action={onToggleActive}>
        <ActiveToggle
          isActive={product.is_active}
          label={product.is_active ? "Hide this product" : "Show this product"}
        />
      </form>

      {confirmingDelete ? (
        <DeleteConfirmBar label="Delete?" onCancel={onCancelDelete} onConfirm={onConfirmDelete} compact />
      ) : (
        <div className="flex items-center gap-2">
          <IconCircleButton label="Edit product" onClick={onEdit}>
            <PencilIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          {allowFeatured || product.is_featured ? (
            <IconCircleButton
              label={product.is_featured ? "Unfeature product" : "Feature product"}
              onClick={onToggleFeatured}
              tone="star"
            >
              <StarIcon className={`h-[17px] w-[17px] ${product.is_featured ? "" : "opacity-40"}`} />
            </IconCircleButton>
          ) : (
            <button
              type="button"
              onClick={onToggleFeatured}
              aria-label="Feature product (Pro)"
              title="Upgrade to Pro to feature products"
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100"
            >
              <StarIcon className="h-3.5 w-3.5" />
              <LockIcon className="h-2.5 w-2.5" />
              <span>Pro</span>
            </button>
          )}
          <IconCircleButton label="Delete product" onClick={onAskDelete} tone="red">
            <TrashIcon className="h-[17px] w-[17px]" />
          </IconCircleButton>
          <LinkInBioRowMenu
            items={[
              {
                label: product.is_sold_out ? "Mark in stock" : "Mark sold out",
                onSelect: onToggleSoldOut,
              },
              { label: "Move up", onSelect: onMoveUp },
              { label: "Move down", onSelect: onMoveDown },
            ]}
          />
        </div>
      )}
    </div>
  );
}
