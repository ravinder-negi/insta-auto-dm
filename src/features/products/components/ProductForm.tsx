"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { acceptFor, prepareUpload } from "@/lib/storage/uploadRules";
import { compressImageForUpload } from "@/lib/storage/compressImage";
import { useToast } from "@/components/ui/Toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { useBilling } from "@/components/billing/BillingProvider";
import { PlanLimitNotice } from "@/components/billing/PlanLimitNotice";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { CameraIcon, TrashIcon } from "@/components/icons";
import { CURRENCIES } from "@/features/products/currencies";
import { formatProductPrice, getDiscountPercent } from "@/features/products/pricing";
import type { ProductFormState } from "@/features/products/actions";


const thinScrollbarClass =
  "[scrollbar-width:thin] [scrollbar-color:rgba(23,22,29,0.12)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-black/10 hover:[&::-webkit-scrollbar-thumb]:bg-black/25";

const fieldWrapClass =
  "flex items-center gap-2 rounded-[10px] border border-[var(--line)] bg-white px-3.5 transition-colors focus-within:border-[var(--primary)] focus-within:ring-3 focus-within:ring-[var(--primary)]/15";
const fieldInputClass = "h-[40px] w-full border-0 bg-transparent text-sm outline-none";

const MAX_PRODUCT_IMAGES = 5;
const CTA_SUGGESTIONS = ["Buy Now", "Shop Now", "View Product", "Get Now"] as const;

export interface ProductFormInitialValues {
  name: string;
  description: string | null;
  image_url: string | null;
  image_urls?: string[];
  product_url: string | null;
  cta_label: string | null;
  price: number | null;
  compare_at_price: number | null;
  currency: string;
  is_featured: boolean;
  is_active: boolean;
  is_sold_out: boolean;
}

export function ProductForm({
  action,
  initialValues,
  submitLabel,
  userId,
  onCancel,
  onSuccess,
}: {
  action: (prevState: ProductFormState, formData: FormData) => Promise<ProductFormState>;
  initialValues?: ProductFormInitialValues;
  submitLabel: string;
  userId: string;
  /** Renders Cancel as a button instead of a link to "/dashboard/products" —
   *  used when the form runs inside a modal. */
  onCancel?: () => void;
  /** Called when `action` reports success without redirecting — used inside
   *  a modal, which closes itself instead of navigating away. */
  onSuccess?: () => void;
}) {
  const toast = useToast();
  const { currentPlan, openPlanModal } = useBilling();
  const allowFeatured = currentPlan ? Boolean(currentPlan.limits.allow_product_featured) : true;
  const [state, formAction, pending] = useActionState<ProductFormState, FormData>(
    action,
    undefined
  );

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const [imageUrls, setImageUrls] = useState<string[]>(() => {
    if (initialValues?.image_urls && initialValues.image_urls.length > 0) {
      return initialValues.image_urls;
    }
    return initialValues?.image_url ? [initialValues.image_url] : [];
  });
  const [uploading, setUploading] = useState(false);
  const [isFeatured, setIsFeatured] = useState(initialValues?.is_featured ?? false);
  const [isActive, setIsActive] = useState(initialValues?.is_active ?? true);
  const [isSoldOut, setIsSoldOut] = useState(initialValues?.is_sold_out ?? false);
  const [nameInput, setNameInput] = useState(initialValues?.name ?? "");
  const [descInput, setDescInput] = useState(initialValues?.description ?? "");
  const [ctaLabel, setCtaLabel] = useState(initialValues?.cta_label ?? "");
  const [priceInput, setPriceInput] = useState(
    initialValues?.price !== null && initialValues?.price !== undefined ? String(initialValues.price) : ""
  );
  const [compareAtInput, setCompareAtInput] = useState(
    initialValues?.compare_at_price !== null && initialValues?.compare_at_price !== undefined
      ? String(initialValues.compare_at_price)
      : ""
  );
  const [currencyValue, setCurrencyValue] = useState(initialValues?.currency ?? "INR");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  const parsedPrice = priceInput.trim() ? Number(priceInput) : null;
  const parsedCompareAt = compareAtInput.trim() ? Number(compareAtInput) : null;
  const validPrice = parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null;
  const validCompareAt =
    parsedCompareAt !== null && Number.isFinite(parsedCompareAt) && parsedCompareAt >= 0
      ? parsedCompareAt
      : null;
  const previewDiscount = getDiscountPercent(validPrice, validCompareAt);
  const previewPriceLabel = validPrice !== null ? formatProductPrice(validPrice, currencyValue) : null;
  const previewMrpLabel =
    previewDiscount !== null && validCompareAt !== null
      ? formatProductPrice(validCompareAt, currencyValue)
      : null;
  const coverImage = imageUrls[0] ?? null;

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - imageUrls.length;
    if (remainingSlots <= 0) {
      toast.error(`You can upload up to ${MAX_PRODUCT_IMAGES} product images.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const selectedFiles = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      toast.info(`Only ${remainingSlots} more image${remainingSlots === 1 ? "" : "s"} can be added (max ${MAX_PRODUCT_IMAGES}).`);
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const uploadedUrls: string[] = [];

      for (let i = 0; i < selectedFiles.length; i++) {
        const rawFile = selectedFiles[i];
        const rawCheck = prepareUpload("product-images", rawFile, "Image");
        if (!rawCheck.ok) {
          toast.error(rawCheck.error);
          continue;
        }

        const file = await compressImageForUpload(rawFile, {
          maxDimension: 1200,
          quality: 0.82,
        });
        const prepared = prepareUpload("product-images", file, "Image");
        if (!prepared.ok) {
          toast.error(prepared.error);
          continue;
        }

        const path = `${userId}/product-${Date.now()}-${i}.${prepared.ext}`;
        const { error } = await supabase.storage
          .from("product-images")
          .upload(path, file, { upsert: true, contentType: prepared.contentType });

        if (error) {
          toast.error(error.message);
          continue;
        }

        const { data } = supabase.storage.from("product-images").getPublicUrl(path);
        uploadedUrls.push(data.publicUrl);
      }

      if (uploadedUrls.length > 0) {
        setImageUrls((prev) => [...prev, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES));
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeImageAt(index: number) {
    setImageUrls((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <form action={formAction} className="flex min-h-0 flex-1 flex-col">
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[1fr_320px] md:overflow-hidden lg:grid-cols-[1fr_360px] ${thinScrollbarClass}`}
      >
        {/* Left pane: form fields */}
        <div
          className={`flex flex-col gap-3 px-5 py-4 sm:px-6 md:overflow-y-auto md:pr-4 lg:px-7 lg:pr-5 ${thinScrollbarClass}`}
        >
          {state && "error" in state && (
            <PlanLimitNotice error={state.error} code={state.code} />
          )}

          {/* 5-slot Photos Grid */}
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold text-[var(--ink)]">Photos</span>
              <span className="text-xs text-[var(--muted)]">
                {imageUrls.length} of {MAX_PRODUCT_IMAGES} · auto-compressed to WebP
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
              {Array.from({ length: MAX_PRODUCT_IMAGES }).map((_, slotIdx) => {
                const url = imageUrls[slotIdx];
                if (url) {
                  return (
                    <div
                      key={`${url}-${slotIdx}`}
                      className={`group relative h-[74px] overflow-hidden rounded-[12px] border border-[var(--line)] bg-[var(--bg)] ${
                        slotIdx === 0 ? "col-span-2 sm:col-span-1" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL */}
                      <img
                        src={url}
                        alt={`Product photo ${slotIdx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {slotIdx === 0 && (
                        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                          Cover
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImageAt(slotIdx)}
                        aria-label={`Remove photo ${slotIdx + 1}`}
                        className="absolute top-1.5 right-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white transition-colors hover:bg-[var(--danger-strong)]"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                }

                if (slotIdx === 0) {
                  return (
                    <label
                      key="slot-0"
                      htmlFor={fileInputId}
                      className="col-span-2 flex h-[74px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] border-[1.5px] border-dashed border-[var(--primary)] bg-[var(--primary)]/5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10 sm:col-span-1"
                    >
                      <CameraIcon className="h-4.5 w-4.5" />
                      <span>{uploading ? "Uploading…" : "Upload cover"}</span>
                    </label>
                  );
                }

                return (
                  <label
                    key={`slot-${slotIdx}`}
                    htmlFor={fileInputId}
                    aria-label={`Add photo ${slotIdx + 1}`}
                    className="flex h-[74px] cursor-pointer items-center justify-center rounded-[12px] border-[1.5px] border-dashed border-[var(--line)] bg-white text-xl font-medium text-[var(--muted)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                  >
                    {uploading ? "…" : "+"}
                  </label>
                );
              })}
            </div>

            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              multiple
              accept={acceptFor("product-images")}
              className="hidden"
              onChange={handleImageChange}
              disabled={uploading}
            />
            <input type="hidden" name="image_url" value={imageUrls[0] ?? ""} />
            <input type="hidden" name="image_urls" value={JSON.stringify(imageUrls)} />
          </div>

          <Field label="Product name" htmlFor="name">
            <div className={fieldWrapClass}>
              <input
                id="name"
                name="name"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Instagram Growth Guide"
                maxLength={80}
                className={fieldInputClass}
              />
            </div>
          </Field>

          <Field label="Description" htmlFor="description">
            <div className={fieldWrapClass}>
              <textarea
                id="description"
                name="description"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                placeholder="What does the buyer get?"
                maxLength={280}
                rows={3}
                className="h-[80px] w-full resize-none border-0 bg-transparent py-2 text-sm outline-none"
              />
            </div>
          </Field>

          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[120px_1fr_1fr]">
              <Field label="Currency" htmlFor="currency">
                <Select
                  name="currency"
                  value={currencyValue}
                  onValueChange={setCurrencyValue}
                >
                  <SelectTrigger
                    id="currency"
                    className="h-[42px] rounded-[10px] border-[var(--line)] bg-white px-3.5 text-sm font-medium text-[var(--ink)] focus:border-[var(--primary)] focus:ring-3 focus:ring-[var(--primary)]/15 dark:border-[var(--line)] dark:bg-white dark:text-[var(--ink)]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code === "INR" ? "INR (₹)" : "USD ($)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Selling price" htmlFor="price">
                <div className={fieldWrapClass}>
                  <input
                    id="price"
                    name="price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="499.00"
                    className={fieldInputClass}
                  />
                </div>
              </Field>

              <Field label="Original price (MRP)" htmlFor="compare_at_price">
                <div className={fieldWrapClass}>
                  <input
                    id="compare_at_price"
                    name="compare_at_price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={compareAtInput}
                    onChange={(e) => setCompareAtInput(e.target.value)}
                    placeholder="999.00"
                    className={fieldInputClass}
                  />
                </div>
              </Field>
            </div>

            {validCompareAt !== null && (validPrice === null || validCompareAt <= validPrice) ? (
              <p className="m-0 text-xs font-medium text-[var(--danger-strong)]">
                Original price (MRP) must be higher than Selling price to show a discount.
              </p>
            ) : (
              <p className="m-0 text-xs text-[var(--muted)]">
                A higher MRP shows as struck through, with the discount.
              </p>
            )}
          </div>

          <Field label="Product link" htmlFor="product_url">
            <div className={fieldWrapClass}>
              <input
                id="product_url"
                name="product_url"
                type="url"
                defaultValue={initialValues?.product_url ?? ""}
                placeholder="https://example.com/product"
                className={fieldInputClass}
              />
            </div>
          </Field>

          <div className="flex flex-col gap-2">
            <Field label="Button text" htmlFor="cta_label">
              <div className={fieldWrapClass}>
                <input
                  id="cta_label"
                  name="cta_label"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="View product"
                  maxLength={40}
                  className={fieldInputClass}
                />
              </div>
            </Field>
            <div className="flex flex-wrap gap-2">
              {CTA_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setCtaLabel(suggestion)}
                  className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    ctaLabel === suggestion
                      ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]"
                      : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--secondary-border)]"
                  }`}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right pane: Live preview + Visibility & toggles */}
        <div
          className={`flex flex-col gap-3 border-t border-[var(--line)] bg-[var(--bg)]/85 px-5 py-4 sm:px-6 md:overflow-y-auto md:border-t-0 md:border-l lg:px-7 ${thinScrollbarClass}`}
        >
          <div className="text-sm font-semibold text-[var(--ink)]">Live preview</div>

          <div
            className={`shrink-0 overflow-hidden rounded-[16px] border border-[var(--line)] bg-white transition-opacity ${
              isActive ? "opacity-100" : "opacity-50"
            }`}
          >
            <div className="relative flex h-[132px] shrink-0 items-center justify-center bg-[var(--neutral-tint)] text-xs font-medium text-[var(--muted)]">
              {coverImage ? (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
                <img
                  src={coverImage}
                  alt="Cover preview"
                  className={`h-full w-full object-cover ${isSoldOut ? "opacity-60 grayscale-[30%]" : ""}`}
                />
              ) : (
                <span>Cover photo</span>
              )}
              {isFeatured && (
                <span className="absolute top-2.5 left-2.5 rounded-full bg-[#ffd66b] px-2.5 py-0.5 text-[11px] font-bold text-[#17161d]">
                  Featured
                </span>
              )}
              {isSoldOut && (
                <span className="absolute top-2.5 right-2.5 rounded-full bg-[#17161d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Sold out
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5 p-3.5">
              <div className="truncate text-[15px] font-bold text-[var(--ink)]">
                {nameInput.trim() || "Product name"}
              </div>
              <div className="line-clamp-2 min-h-[32px] text-xs leading-[16px] text-[var(--muted)]">
                {descInput.trim() || "Your short description appears here."}
              </div>
              <div className="flex min-h-[24px] flex-wrap items-baseline gap-2">
                {previewPriceLabel && (
                  <span className="text-base font-extrabold text-[var(--ink)]">{previewPriceLabel}</span>
                )}
                {previewMrpLabel && (
                  <span className="text-xs font-medium text-[var(--muted)] line-through">
                    {previewMrpLabel}
                  </span>
                )}
                {previewDiscount !== null && (
                  <span className="text-xs font-bold text-[var(--success)]">
                    {previewDiscount}% off
                  </span>
                )}
              </div>
              <div
                className={`flex h-9 items-center justify-center rounded-[10px] text-xs font-semibold text-white ${
                  isSoldOut ? "bg-[var(--muted)]" : "bg-[var(--primary)]"
                }`}
              >
                {isSoldOut ? "Sold out" : ctaLabel.trim() || "View product"}
              </div>
            </div>
          </div>

          <p className="m-0 text-xs text-[var(--muted)]">
            {isActive
              ? "Visible on your public page."
              : "Hidden: not shown on your public page."}
          </p>

          <div className="flex flex-col gap-1.5">
            <div
              role="group"
              aria-label="Status"
              className="grid grid-cols-2 gap-1 rounded-[12px] bg-[var(--line)]/55 p-1"
            >
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => setIsActive(true)}
                className={`h-9 cursor-pointer rounded-[9px] border-0 text-sm font-semibold transition-colors ${
                  isActive ? "bg-white text-[var(--ink)] shadow-xs" : "bg-transparent text-[var(--muted)]"
                }`}
              >
                Active
              </button>
              <button
                type="button"
                aria-pressed={!isActive}
                onClick={() => setIsActive(false)}
                className={`h-9 cursor-pointer rounded-[9px] border-0 text-sm font-semibold transition-colors ${
                  !isActive ? "bg-white text-[var(--ink)] shadow-xs" : "bg-transparent text-[var(--muted)]"
                }`}
              >
                Hidden
              </button>
            </div>
            <input type="hidden" name="is_active" value={isActive ? "on" : ""} />

            <label className="flex min-h-[36px] cursor-pointer items-center justify-between text-sm font-medium text-[var(--ink)]">
              <span>Mark as sold out</span>
              <input
                type="checkbox"
                checked={isSoldOut}
                onChange={() => setIsSoldOut((v) => !v)}
                className="h-4.5 w-4.5 cursor-pointer accent-[var(--primary)]"
              />
            </label>
            <input type="hidden" name="is_sold_out" value={isSoldOut ? "on" : ""} />

            <label className="flex min-h-[36px] cursor-pointer items-center justify-between text-sm font-medium text-[var(--ink)]">
              <span className="flex items-center gap-2">
                <span>Feature this product</span>
                {!allowFeatured && <ProFeatureBadge />}
              </span>
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={() => {
                  if (!allowFeatured && !isFeatured) {
                    openPlanModal();
                    return;
                  }
                  setIsFeatured((v) => !v);
                }}
                className="h-4.5 w-4.5 cursor-pointer accent-[var(--primary)]"
              />
            </label>
            <input type="hidden" name="is_featured" value={isFeatured ? "on" : ""} />
          </div>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[var(--line)] bg-white px-5 py-3.5 sm:px-7">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="h-[44px] flex-1 cursor-pointer rounded-[12px] border border-[var(--line)] bg-white px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--bg)] sm:flex-none"
          >
            Cancel
          </button>
        ) : (
          <Link
            href="/dashboard/products"
            className="inline-flex h-[44px] flex-1 items-center justify-center rounded-[12px] border border-[var(--line)] bg-white px-5 text-sm font-semibold text-[var(--ink)] no-underline sm:flex-none"
          >
            Cancel
          </Link>
        )}
        <button
          type="submit"
          disabled={pending || uploading}
          className="h-[44px] flex-1 cursor-pointer rounded-[12px] border-0 bg-[var(--primary)] px-8 text-sm font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

function StatusSegment({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-[44px] cursor-pointer rounded-full border-[1.5px] px-4.5 font-bold transition-colors ${
        selected
          ? "border-[var(--ink)] bg-[var(--ink)] text-white"
          : "border-[var(--line)] bg-white text-[var(--ink)]"
      }`}
    >
      {label}
    </button>
  );
}

function Field({
  label,
  htmlFor,
  className = "",
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className={`flex flex-col gap-2 ${className}`}>
      <span className="font-semibold">{label}</span>
      {children}
    </label>
  );
}
