"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PlanLimitModalCard } from "@/components/billing/PlanLimitNotice";
import { CloseIcon } from "@/components/icons";
import {
  createProduct,
  getProductFormData,
  updateProduct,
  type ProductFormData,
} from "@/features/products/actions";
import { ProductForm } from "./ProductForm";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string; code?: string }
  | ({ status: "ready" } & ProductFormData);

/** Mounted only while open (the caller gates it with `{open &&
 *  <ProductFormModal .../>}`) so every open is a fresh mount — the data
 *  fetch below always starts from "loading" without needing to reset state
 *  on reopen. */
export function ProductFormModal({
  onClose,
  productId,
  onSaved,
}: {
  onClose: () => void;
  /** Present when editing an existing product; absent when creating one. */
  productId?: string;
  onSaved: () => void;
}) {
  const [data, setData] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    getProductFormData(productId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setData({ status: "error", message: result.error, code: result.code });
        return;
      }
      setData({ status: "ready", ...result });
    });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isEdit = Boolean(productId);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--ink)]/55 p-0 sm:items-center sm:p-4 lg:p-6">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default border-0 bg-transparent"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit product" : "Add product"}
        className="relative flex max-h-[95dvh] w-full max-w-[1080px] flex-col overflow-hidden rounded-t-[24px] bg-white shadow-[0_50px_100px_-30px_rgba(0,0,0,.6)] sm:max-h-[92dvh] sm:rounded-[24px]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5 sm:px-7">
          <div className="flex flex-col gap-0.5">
            <h3 className="m-0 text-[20px] font-extrabold tracking-[-0.02em] sm:text-[22px]">
              {isEdit ? "Edit product" : "Add product"}
            </h3>
            <p className="m-0 text-xs text-[var(--muted)] sm:text-[13px]">
              Only the product name is required.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border-0 bg-[var(--bg)] text-[var(--ink)] transition-colors hover:bg-[var(--secondary-soft-bg)]"
          >
            <CloseIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {data.status === "loading" && (
          <div className="p-6 sm:p-7">
            <ProductFormSkeleton />
          </div>
        )}

        {data.status === "error" && (
          <div className="p-6 sm:p-7">
            <PlanLimitModalCard
              message={data.message}
              code={data.code}
              limitTitle="Product limit reached"
              onClose={onClose}
            />
          </div>
        )}

        {data.status === "ready" && (
          <ProductForm
            action={isEdit ? updateProduct.bind(null, productId as string) : createProduct}
            initialValues={data.initialValues}
            submitLabel={isEdit ? "Save changes" : "Add product"}
            userId={data.userId}
            onCancel={onClose}
            onSuccess={onSaved}
          />
        )}
      </div>
    </div>,
    document.body
  );
}

/** Mirrors ProductForm's field layout so the modal doesn't jump in size once
 *  the product's data finishes loading. */
function ProductFormSkeleton() {
  return (
    <div className="flex flex-col gap-4.5">
      <div className="flex items-center gap-4">
        <span className="h-[84px] w-[84px] shrink-0 animate-pulse rounded-[24px] bg-[var(--neutral-tint)]" />
        <span className="h-[44px] w-32 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
      </div>
      <SkeletonField />
      <div className="flex gap-4">
        <SkeletonField className="flex-1" />
        <SkeletonField className="flex-[2]" />
      </div>
      <span className="h-16 animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />
    </div>
  );
}

function SkeletonField({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <span className="mb-1.5 block h-3.5 w-24 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
      <span className="block h-[50px] animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />
    </div>
  );
}
