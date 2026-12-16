"use client";

import { FormModal } from "@/components/ui/FormModal";
import {
  createLeadMagnet,
  getLeadMagnetFormData,
  updateLeadMagnet,
} from "@/features/lead-magnets/actions";
import { LeadMagnetForm } from "./LeadMagnetForm";

/** Mounted only while open (the caller gates it with `{open &&
 *  <LeadMagnetFormModal .../>}`) so every open is a fresh mount — the data
 *  fetch always starts from "loading" without needing to reset state
 *  on reopen. */
export function LeadMagnetFormModal({
  onClose,
  leadMagnetId,
  onSaved,
}: {
  onClose: () => void;
  /** Present when editing an existing lead magnet; absent when creating one. */
  leadMagnetId?: string;
  onSaved: () => void;
}) {
  const isEdit = Boolean(leadMagnetId);

  return (
    <FormModal
      title={isEdit ? "Edit lead magnet" : "Add lead magnet"}
      subtitle="Title and downloadable file are required."
      variant="split"
      limitTitle="Lead magnet limit reached"
      load={() => getLeadMagnetFormData(leadMagnetId)}
      loadKey={leadMagnetId}
      loadingFallback={
        <div className="p-6 sm:p-7">
          <LeadMagnetFormSkeleton />
        </div>
      }
      onClose={onClose}
      render={(data) => (
        <LeadMagnetForm
          action={isEdit ? updateLeadMagnet.bind(null, leadMagnetId as string) : createLeadMagnet}
          initialValues={data.initialValues}
          submitLabel={isEdit ? "Save changes" : "Add lead magnet"}
          userId={data.userId}
          onCancel={onClose}
          onSuccess={onSaved}
        />
      )}
    />
  );
}

/** Mirrors LeadMagnetForm's field layout so the modal doesn't jump in size
 *  once the lead magnet's data finishes loading. */
function LeadMagnetFormSkeleton() {
  return (
    <div className="flex flex-col gap-4.5">
      <SkeletonField />
      <SkeletonField fieldClassName="h-20" />
      <div className="flex items-center gap-4">
        <span className="h-[84px] w-[84px] shrink-0 animate-pulse rounded-[24px] bg-[var(--neutral-tint)]" />
        <span className="h-[44px] w-32 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
      </div>
      <span className="h-16 animate-pulse rounded-2xl bg-[var(--neutral-tint)]" />
    </div>
  );
}

function SkeletonField({ fieldClassName = "h-[50px]" }: { fieldClassName?: string }) {
  return (
    <div>
      <span className="mb-1.5 block h-3.5 w-24 animate-pulse rounded-full bg-[var(--neutral-tint)]" />
      <span className={`block animate-pulse rounded-2xl bg-[var(--neutral-tint)] ${fieldClassName}`} />
    </div>
  );
}
