import { LockIcon } from "@/components/icons";

/** Compact Pro lock badge shown inline next to plan-gated controls. */
export function ProFeatureBadge({ label = "Pro" }: { label?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase">
      <LockIcon className="h-2.5 w-2.5" />
      {label}
    </span>
  );
}
