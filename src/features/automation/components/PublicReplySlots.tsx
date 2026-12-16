"use client";

import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { fieldClass } from "@/components/ui/controls";
import { PUBLIC_REPLY_MAX_LENGTH } from "@/features/automation/constants";

/** Toggle + rotating public comment-reply inputs shared by Rules and Flows. */
export function PublicReplySlots({
  title = "Auto-Reply to comments on the post",
  description,
  sendPublicReply,
  onTogglePublicReply,
  publicReplyMessages,
  onChangeReplyAt,
  publicReplySlots,
  canUsePublicReply,
  onUpgrade,
}: {
  title?: string;
  description?: string;
  sendPublicReply: boolean;
  onTogglePublicReply: (enabled: boolean) => void;
  publicReplyMessages: string[];
  onChangeReplyAt: (index: number, value: string) => void;
  publicReplySlots: number;
  canUsePublicReply: boolean;
  onUpgrade: () => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p
            className="flex flex-wrap items-center gap-2 text-sm font-semibold"
            style={{ color: "var(--ink)" }}
          >
            <span>{title}</span>
            {!canUsePublicReply && <ProFeatureBadge />}
          </p>
          {description && (
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              {description}
            </p>
          )}
        </div>
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input
            type="checkbox"
            checked={sendPublicReply}
            onChange={(event) => {
              if (!canUsePublicReply && event.target.checked) {
                onUpgrade();
                return;
              }
              onTogglePublicReply(event.target.checked);
            }}
            className="peer sr-only"
          />
          <div className="h-6 w-11 rounded-full bg-[var(--secondary-pale)] transition-colors peer-checked:bg-[var(--success)]" />
          <div className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
        </label>
      </div>

      {sendPublicReply && (
        <div className="animate-fade-in-up mt-3 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              {publicReplySlots === 1
                ? "This reply is posted publicly under matching comments."
                : `Write up to ${publicReplySlots} replies — one is picked at random per comment so your replies don't look like a bot.`}
            </p>
            {publicReplySlots === 1 && (
              <button
                type="button"
                onClick={onUpgrade}
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                style={{ color: "var(--primary)" }}
              >
                <span>Unlock rotating replies</span>
                <ProFeatureBadge />
              </button>
            )}
          </div>

          {Array.from({ length: publicReplySlots }).map((_, index) => {
            const value = publicReplyMessages[index] ?? "";

            return (
              <div key={index} className="flex flex-col">
                <label
                  htmlFor={`public_reply_${index}`}
                  className="mb-1.5 text-sm font-semibold"
                  style={{ color: "var(--ink)" }}
                >
                  Comment response {index + 1}
                  {index === 0 && (
                    <span style={{ color: "var(--primary)" }} aria-hidden="true">
                      {" "}
                      *
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    id={`public_reply_${index}`}
                    value={value}
                    onChange={(event) => onChangeReplyAt(index, event.target.value)}
                    maxLength={PUBLIC_REPLY_MAX_LENGTH}
                    placeholder="Thanks! Please see DMs."
                    className={`${fieldClass} pr-16`}
                  />
                  <span
                    className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs"
                    style={{ color: "var(--muted-soft)" }}
                  >
                    {value.length}/{PUBLIC_REPLY_MAX_LENGTH}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
