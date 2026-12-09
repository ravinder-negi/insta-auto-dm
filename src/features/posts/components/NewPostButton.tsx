"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { useBilling } from "@/components/billing/BillingProvider";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { primaryButtonClass } from "@/components/ui/styles";
import {
  PostComposerModal,
  type PostAccountOption,
} from "./PostComposerModal";

export function NewPostButton({
  accounts,
  label = "New post",
}: {
  accounts: PostAccountOption[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const { currentPlan, openPlanModal } = useBilling();
  const allowed = currentPlan?.limits.allow_posts !== false;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!allowed) {
            openPlanModal();
            return;
          }
          setOpen(true);
        }}
        disabled={allowed && accounts.length === 0}
        className={primaryButtonClass}
      >
        <PlusIcon className="h-4 w-4" />
        {label}
        {!allowed && <ProFeatureBadge />}
      </button>

      {open && (
        <PostComposerModal
          open={open}
          onClose={() => setOpen(false)}
          accounts={accounts}
        />
      )}
    </>
  );
}
