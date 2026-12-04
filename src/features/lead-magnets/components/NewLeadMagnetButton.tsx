"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useBilling } from "@/components/billing/BillingProvider";
import { useToast } from "@/components/ui/Toast";
import { LeadMagnetFormModal } from "./LeadMagnetFormModal";

/** Opens the add-lead-magnet modal, trigger-driven like ConfirmAction — so it
 *  can be dropped in wherever "Add lead magnet" is offered (toolbar, empty
 *  state). */
export function NewLeadMagnetButton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const { currentPlan, openPlanModal } = useBilling();
  const allowed = currentPlan ? Boolean(currentPlan.limits.allow_lead_magnets) : true;

  function handleClick() {
    if (!allowed) {
      toast.info(
        `Lead magnets are not included in the ${currentPlan?.name ?? "Free"} plan.`
      );
      openPlanModal();
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <button type="button" className={className} onClick={handleClick}>
        {children}
      </button>

      {open && (
        <LeadMagnetFormModal
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            toast.success("Lead magnet added.");
            router.refresh();
          }}
        />
      )}
    </>
  );
}
