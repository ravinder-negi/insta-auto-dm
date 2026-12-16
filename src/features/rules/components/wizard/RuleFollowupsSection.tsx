"use client";

import { fieldClass } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { PlusIcon, TrashIcon } from "@/components/icons";
import {
  DM_MAX_LENGTH,
  FOLLOWUP_UNITS,
  MAX_FOLLOWUPS,
  MAX_TOTAL_DELAY_SECONDS,
  followupToMinutes,
  type RuleFollowupValue,
} from "./shared";

const LINE = "var(--line)";
const MUTED = "var(--muted)";
const INK = "var(--ink)";

/** Follow-up DMs section in the rule message step. */
export function RuleFollowupsSection({
  followups,
  delaySeconds,
  canFollowups,
  onUpgrade,
  onChange,
}: {
  followups: RuleFollowupValue[];
  delaySeconds: number;
  canFollowups: boolean;
  onUpgrade: () => void;
  onChange: (next: RuleFollowupValue[]) => void;
}) {
  function updateFollowup(index: number, patch: Partial<RuleFollowupValue>) {
    onChange(
      followups.map((followup, position) =>
        position === index ? { ...followup, ...patch } : followup
      )
    );
  }

  return (
    <div className="border-t pt-6" style={{ borderColor: LINE }}>
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold" style={{ color: INK }}>
        Send follow-up messages
        {!canFollowups && <ProFeatureBadge />}
      </p>
      <p className="mt-1 text-xs" style={{ color: MUTED }}>
        Extra DMs sent after the primary one, each timed from when the
        primary DM goes out. Time delay plus follow-up delay: up to 23
        hours. A longer total can&apos;t be saved.
      </p>

      <div className="mt-3 flex flex-col gap-3">
        {followups.map((followup, index) => (
          <div key={index} className="rounded-xl border p-3.5" style={{ borderColor: LINE }}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold" style={{ color: INK }}>
                Follow-up #{index + 1}
              </p>
              <button
                type="button"
                aria-label={`Remove follow-up ${index + 1}`}
                onClick={() =>
                  onChange(followups.filter((_, position) => position !== index))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-tint)] hover:text-[var(--danger-strong)]"
                style={{ color: "var(--muted-soft)" }}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2 flex gap-2.5">
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={followup.delay_value}
                onChange={(event) =>
                  updateFollowup(index, { delay_value: event.target.value })
                }
                aria-label={`Follow-up ${index + 1} delay`}
                className={`${fieldClass} flex-1`}
              />
              <div className="w-36">
                <Select
                  value={followup.delay_unit}
                  onValueChange={(next) =>
                    updateFollowup(index, {
                      delay_unit: next as RuleFollowupValue["delay_unit"],
                    })
                  }
                >
                  <SelectTrigger aria-label={`Follow-up ${index + 1} delay unit`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FOLLOWUP_UNITS.map((unit) => (
                      <SelectItem key={unit.value} value={unit.value}>
                        {unit.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {delaySeconds + followupToMinutes(followup) * 60 >
              MAX_TOTAL_DELAY_SECONDS && (
              <p className="mt-1.5 text-xs" style={{ color: "var(--danger-strong)" }}>
                Too late: the time delay plus this follow-up must be 23
                hours or less.
              </p>
            )}

            <textarea
              rows={3}
              maxLength={DM_MAX_LENGTH}
              value={followup.message}
              onChange={(event) =>
                updateFollowup(index, { message: event.target.value })
              }
              placeholder="Still interested? Here's that link again 👇"
              aria-label={`Follow-up ${index + 1} message`}
              className={`${fieldClass} mt-2.5`}
            />
          </div>
        ))}

        {followups.length < MAX_FOLLOWUPS && (
          <button
            type="button"
            onClick={() => {
              if (!canFollowups) {
                onUpgrade();
                return;
              }
              onChange([
                ...followups,
                { delay_value: "1", delay_unit: "hour", message: "" },
              ]);
            }}
            className="inline-flex w-fit items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-black/4"
            style={{ borderColor: LINE, color: INK }}
          >
            <PlusIcon className="h-4 w-4" />
            Add a follow-up
          </button>
        )}
      </div>
    </div>
  );
}
