"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useBilling } from "@/components/billing/BillingProvider";
import { useToast } from "@/components/ui/Toast";
import { BroadcastComposeModal, type AccountOption } from "./BroadcastComposeModal";

export function NewBroadcastButton({
  accounts,
  className,
  children,
}: {
  accounts: AccountOption[];
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const { currentPlan, openPlanModal } = useBilling();
  const allowed = currentPlan ? Boolean(currentPlan.limits.allow_broadcasts) : true;

  function handleClick() {
    if (!allowed) {
      toast.info(
        `Broadcast DMs are not included in the ${currentPlan?.name ?? "Free"} plan.`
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
        <BroadcastComposeModal
          accounts={accounts}
          onClose={() => setOpen(false)}
          onSent={(count) => {
            setOpen(false);
            if (count === 0) {
              toast.info("Broadcast created, but no one was in your 24-hour window.");
            } else {
              toast.success(`Broadcast sent to ${count.toLocaleString()} ${count === 1 ? "person" : "people"}.`);
            }
            router.refresh();
          }}
        />
      )}
    </>
  );
}
