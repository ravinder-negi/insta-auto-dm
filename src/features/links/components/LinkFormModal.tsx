"use client";

import { FormModal } from "@/components/ui/FormModal";
import { createLink, getLinkFormData, updateLink } from "@/features/links/actions";
import { LinkForm } from "./LinkForm";

/** Mounted only while open (the caller gates it with `{open && <LinkFormModal
 *  .../>}`) so every open is a fresh mount — the data fetch always
 *  starts from "loading" without needing to reset state on reopen. */
export function LinkFormModal({
  onClose,
  linkId,
  onSaved,
}: {
  onClose: () => void;
  /** Present when editing an existing link; absent when creating one. */
  linkId?: string;
  onSaved: () => void;
}) {
  const isEdit = Boolean(linkId);

  return (
    <FormModal
      title={isEdit ? "Edit link" : "Add link"}
      variant="card"
      limitTitle="Link limit reached"
      load={() => getLinkFormData(linkId)}
      loadKey={linkId}
      loadingFallback={<LinkFormSkeleton />}
      onClose={onClose}
      render={(data) => (
        <LinkForm
          action={isEdit ? updateLink.bind(null, linkId as string) : createLink}
          initialValues={data.initialValues}
          submitLabel={isEdit ? "Save changes" : "Add link"}
          userId={data.userId}
          profile={data.profile}
          onCancel={onClose}
          onSuccess={onSaved}
          showPreview={false}
          bare
        />
      )}
    />
  );
}

/** Mirrors LinkForm's field layout so the modal doesn't jump in size once
 *  the profile data (needed for the live preview, even though it's hidden
 *  here) finishes loading. */
function LinkFormSkeleton() {
  return (
    <div className="flex flex-col gap-4.5">
      <SkeletonField labelWidth="w-10" />
      <SkeletonField labelWidth="w-24" />
      <SkeletonField labelWidth="w-8" />
      <SkeletonField labelWidth="w-10" />

      <div>
        <span className="mb-1.5 block h-3.5 w-24 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <span key={index} className="h-10 w-10 animate-pulse rounded-xl bg-[var(--neutral-tint)]" />
          ))}
          <span className="h-9 w-36 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
        </div>
      </div>

      <span className="h-16 animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />
      <span className="h-16 animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />

      <div className="flex items-center justify-end gap-2.5">
        <span className="h-10 w-20 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
        <span className="h-10 w-28 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
      </div>
    </div>
  );
}

function SkeletonField({ labelWidth }: { labelWidth: string }) {
  return (
    <div>
      <span className={`mb-1.5 block h-3.5 ${labelWidth} animate-pulse rounded-full bg-[var(--neutral-tint)]`} />
      <span className="block h-11 animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />
    </div>
  );
}
