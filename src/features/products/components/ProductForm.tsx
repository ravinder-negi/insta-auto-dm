"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { acceptFor, prepareUpload } from "@/lib/storage/uploadRules";
import { compressImageForUpload } from "@/lib/storage/compressImage";
import { useToast } from "@/components/ui/Toast";
import { useBilling } from "@/components/billing/BillingProvider";
import { PlanLimitNotice } from "@/components/billing/PlanLimitNotice";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { CameraIcon, TrashIcon } from "@/components/icons";
import { CURRENCIES } from "@/features/products/currencies";
import { formatProductPrice, getDiscountPercent } from "@/features/products/pricing";
import type { ProductFormState } from "@/features/products/actions";


const fieldWrapClass =
  "flex items-center gap-2 rounded-[14px] border-[1.5px] border-[var(--line)] bg-[var(--bg)] px-3.5 transition-colors focus-within:border-[var(--primary)] focus-within:bg-white focus-within:ring-4 focus-within:ring-[var(--primary)]/15";
const fieldInputClass = "min-h-[50px] w-full border-0 bg-transparent outline-none";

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
    <form action={formAction} className="flex flex-col gap-4.5">
      {state && "error" in state && (
        <PlanLimitNotice error={state.error} code={state.code} />
      )}

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            Product photos ({imageUrls.length}/{MAX_PRODUCT_IMAGES})
          </span>
          {imageUrls.length < MAX_PRODUCT_IMAGES && (
            <label
              htmlFor={fileInputId}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4 text-sm font-semibold transition-colors hover:border-[var(--secondary-border)]"
            >
              <CameraIcon className="h-4 w-4" />
              {uploading ? "Uploading…" : imageUrls.length > 0 ? "Add photos" : "Upload photos"}
            </label>
          )}
        </div>

        {imageUrls.length > 0 ? (
          <div className="flex flex-wrap gap-3">
            {imageUrls.map((url, index) => (
              <div
                key={`${url}-${index}`}
                className="group relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL */}
                <img src={url} alt={`Product photo ${index + 1}`} className="h-full w-full object-cover" />
                {index === 0 && (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeImageAt(index)}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute top-1.5 right-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-[var(--danger-strong)]"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <label
            htmlFor={fileInputId}
            className="flex h-[84px] cursor-pointer items-center gap-3.5 rounded-[20px] border-[1.5px] border-dashed border-[var(--line)] bg-[var(--bg)] px-4 text-sm text-[var(--muted)] transition-colors hover:border-[var(--primary)]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[linear-gradient(135deg,var(--violet)_0%,var(--primary)_100%)] text-white">
              <CameraIcon className="h-5 w-5" />
            </span>
            <span>
              Upload up to {MAX_PRODUCT_IMAGES} product photos (auto-compressed to WebP for fast loading)
            </span>
          </label>
        )}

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
            defaultValue={initialValues?.name}
            placeholder="e.g. Instagram Growth Guide"
            maxLength={80}
            className={fieldInputClass}
          />
        </div>
      </Field>

      <Field label="Description (optional)" htmlFor="description">
        <div className={fieldWrapClass}>
          <textarea
            id="description"
            name="description"
            defaultValue={initialValues?.description ?? ""}
            placeholder="A short description of what this product offers."
            maxLength={280}
            rows={3}
            className={`${fieldInputClass} resize-none py-3`}
          />
        </div>
      </Field>

      <Field label="Product URL (optional)" htmlFor="product_url">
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
        <p className="mt-1.5 text-xs text-[var(--muted)]">
          Where visitors can learn more or purchase this product. Opens in a new tab.
        </p>
      </Field>

      <Field label="Button text (optional)" htmlFor="cta_label">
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
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {CTA_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setCtaLabel(suggestion)}
              className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                ctaLabel === suggestion
                  ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]"
                  : "border-[var(--line)] bg-white text-[var(--muted)] hover:border-[var(--secondary-border)] hover:text-[var(--ink)]"
              }`}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </Field>

      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_112px]">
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

          <Field label="MRP / Original price" htmlFor="compare_at_price">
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

          <Field label="Currency" htmlFor="currency">
            <div className={fieldWrapClass}>
              <select
                id="currency"
                name="currency"
                value={currencyValue}
                onChange={(e) => setCurrencyValue(e.target.value)}
                className={`${fieldInputClass} appearance-none`}
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code === "INR" ? "INR (₹)" : "USD ($)"}
                  </option>
                ))}
              </select>
            </div>
          </Field>
        </div>

        {previewDiscount !== null && validPrice !== null && validCompareAt !== null ? (
          <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
            <span>Shown on card:</span>
            <span className="font-bold text-[var(--ink)]">
              {formatProductPrice(validPrice, currencyValue)}
            </span>
            <span className="line-through">{formatProductPrice(validCompareAt, currencyValue)}</span>
            <span className="rounded-full bg-[var(--success)]/15 px-2 py-0.5 font-extrabold text-[var(--success)]">
              {previewDiscount}% OFF
            </span>
          </p>
        ) : validCompareAt !== null && (validPrice === null || validCompareAt <= validPrice) ? (
          <p className="m-0 text-xs font-medium text-[var(--danger-strong)]">
            MRP / Original price must be higher than Selling price to show a discount.
          </p>
        ) : (
          <p className="m-0 text-xs text-[var(--muted)]">
            Optional. Add an MRP higher than your selling price to show a strikethrough discount.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <span className="font-semibold">Status</span>
          <div role="group" aria-label="Status" className="flex gap-2">
            <StatusSegment label="Active" selected={isActive} onClick={() => setIsActive(true)} />
            <StatusSegment label="Hidden" selected={!isActive} onClick={() => setIsActive(false)} />
          </div>
          <input type="hidden" name="is_active" value={isActive ? "on" : ""} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={isSoldOut}
            onClick={() => setIsSoldOut((value) => !value)}
            className="inline-flex min-h-[48px] cursor-pointer items-center gap-3 rounded-full border-[1.5px] border-[var(--line)] bg-white py-0 pr-4 pl-2 font-semibold"
          >
            <span
              className="inline-block h-[30px] w-12 shrink-0 rounded-full p-[3px] transition-colors"
              style={{ background: isSoldOut ? "var(--danger-strong)" : "var(--line)" }}
            >
              <span
                className="block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] transition-transform"
                style={{ transform: isSoldOut ? "translateX(18px)" : "translateX(0)" }}
              />
            </span>
            <span>Sold out</span>
          </button>
          <input type="hidden" name="is_sold_out" value={isSoldOut ? "on" : ""} />

          <button
            type="button"
            role="switch"
            aria-checked={isFeatured}
            onClick={() => {
              if (!allowFeatured && !isFeatured) {
                openPlanModal();
                return;
              }
              setIsFeatured((value) => !value);
            }}
            className="inline-flex min-h-[48px] cursor-pointer items-center gap-3 rounded-full border-[1.5px] border-[var(--line)] bg-white py-0 pr-4 pl-2 font-semibold"
          >
            <span
              className="inline-block h-[30px] w-12 shrink-0 rounded-full p-[3px] transition-colors"
              style={{ background: isFeatured ? "var(--success)" : "var(--line)" }}
            >
              <span
                className="block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] transition-transform"
                style={{ transform: isFeatured ? "translateX(18px)" : "translateX(0)" }}
              />
            </span>
            <span>Featured</span>
            {!allowFeatured && <ProFeatureBadge />}
          </button>
          <input type="hidden" name="is_featured" value={isFeatured ? "on" : ""} />
        </div>
      </div>

      <div className="mt-1 flex flex-wrap gap-2.5">
        <button
          type="submit"
          disabled={pending || uploading}
          className="min-h-[54px] flex-1 basis-[200px] cursor-pointer rounded-full border-0 bg-[var(--primary)] font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[54px] cursor-pointer rounded-full border-[1.5px] border-[var(--line)] bg-white px-6 font-semibold"
          >
            Cancel
          </button>
        ) : (
          <Link
            href="/dashboard/products"
            className="inline-flex min-h-[54px] items-center rounded-full border-[1.5px] border-[var(--line)] bg-white px-6 font-semibold"
          >
            Cancel
          </Link>
        )}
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
