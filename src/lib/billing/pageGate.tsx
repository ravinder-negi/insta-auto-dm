import "server-only";
import type { ReactElement } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { getUserBillingContext } from "@/lib/billing/plans";
import { PlanFeatureGate } from "@/components/billing/PlanFeatureGate";
import type { PlanFeatureKey } from "@/lib/plans/limits";

/** Checks authentication and plan feature entitlement for a server-rendered dashboard page.
 *  Returns `{ gate }` to render directly when the feature is disabled on the user's plan. */
export async function checkPageFeatureAccess(
  featureKey: PlanFeatureKey,
  copy: { featureName: string; description: string }
): Promise<{ userId: string; gate: ReactElement | null }> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const billing = await getUserBillingContext(user.id);
  if (billing.currentPlan.limits[featureKey] === false) {
    return {
      userId: user.id,
      gate: (
        <PlanFeatureGate
          featureName={copy.featureName}
          planName={billing.currentPlan.name}
          description={copy.description}
        />
      ),
    };
  }

  return { userId: user.id, gate: null };
}
