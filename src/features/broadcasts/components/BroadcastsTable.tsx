"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { Avatar } from "@/components/ui/Avatar";
import { CheckIcon, ClockIcon, SendIcon, TrashIcon, UsersIcon } from "@/components/icons";
import { formatDate, formatTime } from "@/lib/utils/format";
import { deleteBroadcast } from "@/features/broadcasts/actions";

export interface BroadcastRow {
  id: string;
  name: string;
  message: string;
  buttons: { label: string; url: string }[];
  card_title: string | null;
  card_subtitle: string | null;
  status: "draft" | "sending" | "sent";
  audience_count: number;
  sent_count: number;
  failed_count: number;
  created_at: string;
  accountHandle: string;
}

function StatusBadge({ status }: { status: BroadcastRow["status"] }) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
        <CheckIcon className="h-3 w-3" />
        Sent
      </span>
    );
  }
  if (status === "sending") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
        <ClockIcon className="h-3 w-3" />
        Sending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-600">
      Draft
    </span>
  );
}

function DeliveryBar({ sent, failed, total }: { sent: number; failed: number; total: number }) {
  if (total === 0) return null;
  const sentPct = Math.round((sent / total) * 100);
  const failedPct = Math.round((failed / total) * 100);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
        <div className="bg-green-400 transition-all" style={{ width: `${sentPct}%` }} />
        <div className="bg-red-400 transition-all" style={{ width: `${failedPct}%` }} />
      </div>
      <p className="text-xs" style={{ color: "var(--muted)" }}>
        {sent} sent{failed > 0 ? `, ${failed} failed` : ""} / {total} total
      </p>
    </div>
  );
}

export function BroadcastsTable({ rows }: { rows: BroadcastRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(id: string): Promise<void> {
    const result = await deleteBroadcast(id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Broadcast deleted.");
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.map((row) => (
        <div
          key={row.id}
          className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-start sm:gap-6"
          style={{ borderColor: "var(--line)", backgroundColor: "var(--background)" }}
        >
          {/* Account avatar */}
          <Avatar name={row.accountHandle} size="md" className="shrink-0" />

          {/* Main content */}
          <div className="min-w-0 flex-1 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <p className="font-semibold leading-tight" style={{ color: "var(--ink)" }}>
                  {row.name}
                </p>
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  @{row.accountHandle} &middot; {formatDate(row.created_at)}, {formatTime(row.created_at)}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>

            {/* Message / Card preview */}
            {(row.message || row.card_title) && (
              <p
                className="line-clamp-2 text-sm leading-relaxed"
                style={{ color: "var(--muted)" }}
              >
                {row.message ||
                  [row.card_title, row.card_subtitle].filter(Boolean).join(" — ")}
              </p>
            )}

            {row.buttons.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {row.buttons.map((btn, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-medium"
                    style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                  >
                    {btn.label}
                  </span>
                ))}
              </div>
            )}

            {/* Delivery stats */}
            {row.status !== "draft" && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-4 text-xs font-medium" style={{ color: "var(--muted)" }}>
                  <span className="flex items-center gap-1.5">
                    <UsersIcon className="h-3.5 w-3.5" />
                    {row.audience_count.toLocaleString()} reached
                  </span>
                  {row.sent_count > 0 && (
                    <span className="flex items-center gap-1.5 text-green-600">
                      <CheckIcon className="h-3.5 w-3.5" />
                      {row.sent_count.toLocaleString()} delivered
                    </span>
                  )}
                </div>
                <DeliveryBar
                  sent={row.sent_count}
                  failed={row.failed_count}
                  total={row.audience_count}
                />
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
            {row.status === "draft" && (
              <ConfirmAction
                title="Delete broadcast"
                description="This will permanently delete this draft. This cannot be undone."
                confirmLabel="Delete"
                action={() => handleDelete(row.id)}
                trigger={
                  <button
                    type="button"
                    aria-label="Delete broadcast"
                    className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-red-50 hover:text-red-600"
                    style={{ color: "var(--muted)" }}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                }
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
