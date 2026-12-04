import { LockIcon } from "@/components/icons";
import { ManagePlanButton } from "@/components/billing/ManagePlanButton";
import { displayFont, linkInBioCssVars, linkInBioWrapperClass } from "@/lib/linkInBioTheme";

/** Full-page upgrade gate shown when a user visits a plan-restricted route directly. */
export function PlanFeatureGate({
  featureName,
  planName,
  description,
}: {
  featureName: string;
  planName: string;
  description: string;
}) {
  return (
    <div className={linkInBioWrapperClass} style={linkInBioCssVars}>
      <div className="flex min-h-[60vh] items-center justify-center py-10">
        <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-[36px] border-[1.5px] border-dashed border-[var(--line)] bg-white px-8 py-12 text-center shadow-[0_24px_60px_-30px_rgba(21,19,28,0.18)]">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--tint)] text-[var(--primary)]">
            <LockIcon className="h-6 w-6" />
          </span>

          <div className="flex flex-col gap-2">
            <span className="mx-auto inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold tracking-wide text-amber-800 uppercase">
              Upgrade required
            </span>
            <h1 className={`m-0 ${displayFont} text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl`}>
              Unlock {featureName}
            </h1>
            <p className="m-0 text-sm leading-relaxed text-[var(--muted)]">
              {description} Your current <strong>{planName}</strong> plan does not include{" "}
              {featureName.toLowerCase()}.
            </p>
          </div>

          <ManagePlanButton />
        </div>
      </div>
    </div>
  );
}
