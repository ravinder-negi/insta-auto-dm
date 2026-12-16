"use client";

import Link from "next/link";
import { InstagramIcon, PlusIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormModal } from "@/components/ui/FormModal";
import { WizardShellSkeleton } from "@/components/ui/WizardShell";
import { createFlow, getFlowFormData, updateFlow } from "@/features/flows/actions";
import { FlowWizard } from "./wizard/FlowWizard";

/** Mounted only while open (the caller gates it with `{open && <FlowFormModal
 *  .../>}`) so every open is a fresh mount — the data fetch always
 *  starts from "loading" without needing to reset state on reopen. */
export function FlowFormModal({
  onClose,
  flowId,
  onSaved,
}: {
  onClose: () => void;
  /** Present when editing an existing flow; absent when creating one. */
  flowId?: string;
  onSaved: () => void;
}) {
  const isEdit = Boolean(flowId);

  return (
    <FormModal
      title={isEdit ? "Edit flow" : "Create flow"}
      variant="wizard"
      limitTitle="DM Flow limit reached"
      load={() => getFlowFormData(flowId)}
      loadKey={flowId}
      loadingFallback={<WizardShellSkeleton stepCount={4} />}
      onClose={onClose}
      render={(data) =>
        data.accounts.length === 0 ? (
          <div className="rounded-[30px] border p-6" style={{ borderColor: "var(--line)", backgroundColor: "#fff" }}>
            <EmptyState
              icon={<InstagramIcon className="h-6 w-6" />}
              title="Connect an account first"
              description="A flow needs an Instagram account to listen to."
              action={
                <Link
                  href="/dashboard/accounts"
                  className="mt-2 inline-flex min-h-[48px] items-center gap-2 rounded-full px-6 text-sm font-bold text-white"
                  style={{ backgroundColor: "var(--primary)" }}
                >
                  <PlusIcon className="h-4 w-4" />
                  Connect Instagram account
                </Link>
              }
            />
          </div>
        ) : (
          <FlowWizard
            accounts={data.accounts}
            linkInBio={data.linkInBio}
            action={isEdit ? updateFlow.bind(null, flowId as string) : createFlow}
            initialValues={data.initialValues}
            submitLabel={isEdit ? "Save changes" : "Create flow"}
            onCancel={onClose}
            onSuccess={onSaved}
          />
        )
      }
    />
  );
}
