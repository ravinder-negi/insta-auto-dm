"use client";

import { useBilling } from "@/components/billing/BillingProvider";
import { PublicReplySlots } from "@/features/automation/components/PublicReplySlots";
import { clampPublicReplySlots } from "@/lib/plans/limits";
import { PUBLIC_REPLY_MAX_LENGTH, PUBLIC_REPLY_SLOTS } from "./shared";

export function SettingsStep({
  sendPublicReply,
  onSendPublicReplyChange,
  publicReplyMessages,
  onPublicReplyMessagesChange,
}: {
  sendPublicReply: boolean;
  onSendPublicReplyChange: (value: boolean) => void;
  publicReplyMessages: string[];
  onPublicReplyMessagesChange: (values: string[]) => void;
}) {
  const { currentPlan, openPlanModal } = useBilling();
  const canUsePublicReply = currentPlan
    ? Boolean(currentPlan.limits.allow_flow_public_reply)
    : true;
  const publicReplySlots = currentPlan
    ? Math.min(PUBLIC_REPLY_SLOTS, clampPublicReplySlots(currentPlan.limits.max_flow_public_replies))
    : PUBLIC_REPLY_SLOTS;

  function setReplyAt(index: number, message: string) {
    const next = Array.from(
      { length: publicReplySlots },
      (_, slot) => publicReplyMessages[slot] ?? ""
    );
    next[index] = message.slice(0, PUBLIC_REPLY_MAX_LENGTH);
    onPublicReplyMessagesChange(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <PublicReplySlots
        description={`Posts a public reply under the commenter's comment (e.g. "Got it, check your inbox!") when the flow starts, in addition to step 1's DM.`}
        sendPublicReply={sendPublicReply}
        onTogglePublicReply={onSendPublicReplyChange}
        publicReplyMessages={publicReplyMessages}
        onChangeReplyAt={setReplyAt}
        publicReplySlots={publicReplySlots}
        canUsePublicReply={canUsePublicReply}
        onUpgrade={openPlanModal}
      />
    </div>
  );
}
