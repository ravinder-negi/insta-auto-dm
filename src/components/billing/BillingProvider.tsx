"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { Plan } from "@/types";
import { PlanModal } from "./PlanModal";

interface BillingContextValue {
  plans: Plan[];
  currentPlan: Plan | null;
  currentPlanId: string | null;
  openPlanModal: () => void;
}

const BillingContext = createContext<BillingContextValue>({
  plans: [],
  currentPlan: null,
  currentPlanId: null,
  openPlanModal: () => {},
});

export function BillingProvider({
  plans,
  currentPlan = null,
  currentPlanId,
  children,
}: {
  plans: Plan[];
  currentPlan?: Plan | null;
  currentPlanId: string | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <BillingContext.Provider
      value={{
        plans,
        currentPlan,
        currentPlanId,
        openPlanModal: () => setOpen(true),
      }}
    >
      {children}
      <PlanModal
        open={open}
        onClose={() => setOpen(false)}
        plans={plans}
        currentPlanId={currentPlanId}
      />
    </BillingContext.Provider>
  );
}

export function useBilling() {
  return useContext(BillingContext);
}
