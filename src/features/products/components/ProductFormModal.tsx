"use client";

import { FormModal } from "@/components/ui/FormModal";
import { createProduct, getProductFormData, updateProduct } from "@/features/products/actions";
import { ProductForm } from "./ProductForm";

/** Mounted only while open (the caller gates it with `{open &&
 *  <ProductFormModal .../>}`) so every open is a fresh mount — the data
 *  fetch always starts from "loading" without needing to reset state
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
  const isEdit = Boolean(productId);

  return (
    <FormModal
      title={isEdit ? "Edit product" : "Add product"}
      subtitle="Only the product name is required."
      variant="split"
      limitTitle="Product limit reached"
      load={() => getProductFormData(productId)}
      loadKey={productId}
      loadingFallback={
        <div className="p-6 sm:p-7">
          <ProductFormSkeleton />
        </div>
      }
      onClose={onClose}
      render={(data) => (
        <ProductForm
          action={isEdit ? updateProduct.bind(null, productId as string) : createProduct}
          initialValues={data.initialValues}
          submitLabel={isEdit ? "Save changes" : "Add product"}
          userId={data.userId}
          onCancel={onClose}
          onSuccess={onSaved}
        />
      )}
    />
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
