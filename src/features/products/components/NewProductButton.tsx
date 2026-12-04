"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useBilling } from "@/components/billing/BillingProvider";
import { useToast } from "@/components/ui/Toast";
import { ProductFormModal } from "./ProductFormModal";

/** Opens the add-product modal, trigger-driven like ConfirmAction — so it
 *  can be dropped in wherever "Add product" is offered (toolbar, empty
 *  state). */
export function NewProductButton({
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
  const allowed = currentPlan ? Boolean(currentPlan.limits.allow_products) : true;

  function handleClick() {
    if (!allowed) {
      toast.info(
        `Products are not included in the ${currentPlan?.name ?? "Free"} plan.`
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
        <ProductFormModal
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            toast.success("Product added.");
            router.refresh();
          }}
        />
      )}
    </>
  );
}
