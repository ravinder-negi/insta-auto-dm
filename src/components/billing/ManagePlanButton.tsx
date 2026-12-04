"use client";

import { ArrowRightIcon, SparkleIcon } from "@/components/icons";
import { useBilling } from "./BillingProvider";

/** Button that opens the shared PlanModal from server-rendered pages like Settings. */
export function ManagePlanButton() {
  const { openPlanModal } = useBilling();

  return (
    <button
      type="button"
      onClick={openPlanModal}
      className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-white transition-all hover:brightness-110"
    >
      <SparkleIcon className="h-4 w-4" />
      Manage plan
      <ArrowRightIcon className="h-3.5 w-3.5" />
    </button>
  );
}
