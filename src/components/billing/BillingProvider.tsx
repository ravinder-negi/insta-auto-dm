"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { isBillingEnabled } from "@/lib/billing/config";
import type { Plan, Subscription } from "@/types";
import { PlanModal } from "./PlanModal";

interface BillingContextValue {
  plans: Plan[];
  currentPlan: Plan | null;
  currentPlanId: string | null;
  subscription: Subscription | null;
  openPlanModal: () => void;
}

const BillingContext = createContext<BillingContextValue>({
  plans: [],
  currentPlan: null,
  currentPlanId: null,
  subscription: null,
  openPlanModal: () => {},
});

export function BillingProvider({
  plans,
  currentPlan = null,
  currentPlanId,
  subscription = null,
  children,
}: {
  plans: Plan[];
  currentPlan?: Plan | null;
  currentPlanId: string | null;
  subscription?: Subscription | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <BillingContext.Provider
      value={{
        plans,
        currentPlan,
        currentPlanId,
        subscription,
        openPlanModal: isBillingEnabled ? () => setOpen(true) : () => {},
      }}
    >
      {children}
      {isBillingEnabled && (
        <PlanModal
          open={open}
          onClose={() => setOpen(false)}
          plans={plans}
          currentPlanId={currentPlanId}
          subscription={subscription}
        />
      )}
    </BillingContext.Provider>
  );
}

export function useBilling() {
  return useContext(BillingContext);
}
