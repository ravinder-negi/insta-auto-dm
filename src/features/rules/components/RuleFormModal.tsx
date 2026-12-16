"use client";

import Link from "next/link";
import { InstagramIcon, PlusIcon } from "@/components/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormModal } from "@/components/ui/FormModal";
import { WizardShellSkeleton } from "@/components/ui/WizardShell";
import { createRule, getRuleFormData, updateRule } from "@/features/rules/actions";
import { RuleWizard } from "./wizard/RuleWizard";

/** Mounted only while open (the caller gates it with `{open && <RuleFormModal
 *  .../>}`) so every open is a fresh mount — the data fetch always
 *  starts from "loading" without needing to reset state on reopen. */
export function RuleFormModal({
  onClose,
  ruleId,
  onSaved,
}: {
  onClose: () => void;
  /** Present when editing an existing rule; absent when creating one. */
  ruleId?: string;
  onSaved: () => void;
}) {
  const isEdit = Boolean(ruleId);

  return (
    <FormModal
      title={isEdit ? "Edit AutoDM" : "Create AutoDM"}
      variant="wizard"
      limitTitle="AutoDM limit reached"
      load={() => getRuleFormData(ruleId)}
      loadKey={ruleId}
      loadingFallback={<WizardShellSkeleton stepCount={5} />}
      onClose={onClose}
      render={(data) =>
        data.accounts.length === 0 ? (
          <div className="rounded-[30px] border p-6" style={{ borderColor: "var(--line)", backgroundColor: "#fff" }}>
            <EmptyState
              icon={<InstagramIcon className="h-6 w-6" />}
              title="Connect an account first"
              description="An AutoDM needs an Instagram account to listen to."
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
          <RuleWizard
            accounts={data.accounts}
            linkInBio={data.linkInBio}
            action={isEdit ? updateRule.bind(null, ruleId as string) : createRule}
            initialValues={data.initialValues}
            submitLabel={isEdit ? "Save changes" : "Create AutoDM"}
            onCancel={onClose}
            onSuccess={onSaved}
          />
        )
      }
    />
  );
}
