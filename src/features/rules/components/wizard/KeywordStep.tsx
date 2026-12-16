"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { InfoIcon } from "@/components/icons";
import { ChipInput } from "@/features/automation/components/ChipInput";
import { PublicReplySlots } from "@/features/automation/components/PublicReplySlots";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { useBilling } from "@/components/billing/BillingProvider";
import { clampPublicReplySlots } from "@/lib/plans/limits";
import {
  DM_REPEAT_OPTIONS,
  PUBLIC_REPLY_MAX_LENGTH,
  PUBLIC_REPLY_SLOTS,
  type KeywordMatch,
  type RuleWizardValues,
  type UpdateValue,
} from "./shared";

const COPY = {
  comment_keyword: {
    legend: "What kind of comment should trigger this automation?",
    anyOption: "Any comment",
    anyNotice:
      "Every comment triggers this AutoDM — no keyword needed. Your own comments and replies are ignored.",
    includeLabel: "Should include any of these:",
    includePlaceholder: "Type a keyword (min. 1 character)",
    includeHint: (
      <>
        Keywords are not case-sensitive (e.g. &quot;Hello&quot; and
        &quot;hello&quot; are treated the same). A comment triggers this
        AutoDM when it contains a keyword as a whole word — the keyword
        &quot;ai&quot; matches &quot;ai&quot; but not &quot;pain&quot;.
      </>
    ),
    excludeHint:
      "An excluded keyword anywhere in the comment stops this AutoDM, even when a trigger keyword also matches.",
  },
  story_reply: {
    legend: "What kind of story reply should trigger this automation?",
    anyOption: "Any reply",
    anyNotice:
      "Every reply to this story triggers this AutoDM — no keyword needed. Your own messages are ignored.",
    includeLabel: "Should include any of these:",
    includePlaceholder: "Type a keyword (min. 1 character)",
    includeHint: (
      <>
        Keywords are not case-sensitive. A story reply triggers this AutoDM
        when it contains a keyword as a whole word — the keyword
        &quot;ai&quot; matches &quot;ai&quot; but not &quot;pain&quot;.
      </>
    ),
    excludeHint:
      "An excluded keyword anywhere in the reply stops this AutoDM, even when a trigger keyword also matches.",
  },
  live_comment: {
    legend: "What kind of Live comment should trigger this automation?",
    anyOption: "Any comment",
    anyNotice:
      "Every comment on any of your Lives triggers this AutoDM — no keyword needed. Your own comments and replies are ignored.",
    includeLabel: "Should include any of these:",
    includePlaceholder: "Type a keyword (min. 1 character)",
    includeHint: (
      <>
        Keywords are not case-sensitive (e.g. &quot;Hello&quot; and
        &quot;hello&quot; are treated the same). A comment triggers this
        AutoDM when it contains a keyword as a whole word — the keyword
        &quot;ai&quot; matches &quot;ai&quot; but not &quot;pain&quot;.
      </>
    ),
    excludeHint:
      "An excluded keyword anywhere in the comment stops this AutoDM, even when a trigger keyword also matches.",
  },
  dm_keyword: {
    legend: "What kind of DM should trigger this automation?",
    anyOption: "",
    anyNotice: "",
    includeLabel: "Trigger keywords:",
    includePlaceholder: "Type a keyword, e.g. GUIDE",
    includeHint: (
      <>
        Keywords are not case-sensitive. Pick a word people wouldn&apos;t use
        in normal conversation, like &quot;GUIDE&quot; or &quot;PRICE&quot;.
      </>
    ),
    excludeHint:
      "An excluded keyword anywhere in the message stops this AutoDM, even when a trigger keyword also matches.",
  },
  post_share: {
    legend: "What triggers this automation?",
    anyOption: "Any share",
    anyNotice:
      "Sharing any post or reel of this account into a DM triggers this AutoDM — a shared post carries no text, so there's no keyword to match.",
    includeLabel: "Should include any of these:",
    includePlaceholder: "Type a keyword (min. 1 character)",
    includeHint: <></>,
    excludeHint: "",
  },
} as const;

export function KeywordStep({
  values,
  update,
}: {
  values: RuleWizardValues;
  update: UpdateValue;
}) {
  const [showExcluded, setShowExcluded] = useState(
    values.excluded_keywords.length > 0
  );
  const { currentPlan, openPlanModal } = useBilling();
  const canUseAnyKeyword = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_any_keyword)
    : true;
  const canUseExcluded = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_excluded_keywords)
    : true;
  const canUsePublicReply = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_public_reply)
    : true;
  const maxKeywords = currentPlan ? currentPlan.limits.max_rule_keywords : null;
  const maxExcludedKeywords = currentPlan
    ? currentPlan.limits.max_rule_excluded_keywords
    : null;
  const publicReplySlots = currentPlan
    ? Math.min(PUBLIC_REPLY_SLOTS, clampPublicReplySlots(currentPlan.limits.max_rule_public_replies))
    : PUBLIC_REPLY_SLOTS;

  const copy = COPY[values.trigger_type];
  const isStory = values.trigger_type === "story_reply";
  const isLive = values.trigger_type === "live_comment";
  const isShare = values.trigger_type === "post_share";
  const isDm = values.trigger_type === "dm_keyword";

  const matches: { value: KeywordMatch; label: string }[] = [
    { value: "specific", label: "Specific keyword" },
    { value: "any", label: copy.anyOption },
  ];

  function setReplyAt(index: number, message: string) {
    const next = Array.from(
      { length: publicReplySlots },
      (_, slot) => values.public_reply_messages[slot] ?? ""
    );
    next[index] = message.slice(0, PUBLIC_REPLY_MAX_LENGTH);
    update("public_reply_messages", next);
  }

  return (
    <div className="flex flex-col gap-6">
      {isDm && (
        <fieldset>
          <legend className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {copy.legend}
          </legend>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {[
              {
                exact: true,
                label: "Message is the keyword",
                hint: "“Guide” or “GUIDE!” triggers. “Can you guide me?” doesn’t.",
              },
              {
                exact: false,
                label: "Message contains the keyword",
                hint: "Any message with the keyword as a whole word triggers, even mid-conversation.",
              },
            ].map((option) => {
              const active = option.exact === values.keyword_exact;
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update("keyword_exact", option.exact)}
                  className="flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 hover:border-[var(--secondary-border)] hover:bg-[var(--secondary-faint-bg)]"
                  style={
                    active
                      ? { borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)", boxShadow: "0 0 0 2px color-mix(in srgb, var(--primary) 15%, transparent)" }
                      : { borderColor: "var(--line)", backgroundColor: "#fff" }
                  }
                >
                  <span
                    className="text-sm font-semibold"
                    style={{ color: active ? "var(--primary-strong)" : "var(--ink)" }}
                  >
                    {option.label}
                  </span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    {option.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {!isShare && !isDm && (
        <fieldset>
          <legend className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
            {copy.legend}
          </legend>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {matches.map((option) => {
              const active = option.value === values.keyword_match;
              const isAnyLocked = option.value === "any" && !canUseAnyKeyword;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (isAnyLocked && !active) {
                      openPlanModal();
                      return;
                    }
                    update("keyword_match", option.value);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-200 hover:border-[var(--secondary-border)] hover:bg-[var(--secondary-faint-bg)] ${
                    isAnyLocked && !active ? "opacity-75" : ""
                  }`}
                  style={
                    active
                      ? { borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)", color: "var(--primary-strong)", boxShadow: "0 0 0 2px color-mix(in srgb, var(--primary) 15%, transparent)" }
                      : { borderColor: "var(--line)", backgroundColor: "#fff", color: "var(--ink)" }
                  }
                >
                  <span>{option.label}</span>
                  {isAnyLocked && <ProFeatureBadge />}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {isShare ? (
        <p
          className="flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs"
          style={{ borderColor: "#F0D9A6", backgroundColor: "var(--warning-tint)", color: "var(--warning-text)" }}
        >
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
          {copy.anyNotice}
        </p>
      ) : values.keyword_match === "specific" ? (
        <div className="flex flex-col gap-5">
          <ChipInput
            label={copy.includeLabel}
            placeholder={copy.includePlaceholder}
            values={values.keywords}
            maxItems={maxKeywords}
            onUpgrade={openPlanModal}
            onChange={(next) => update("keywords", next)}
            hint={copy.includeHint}
          />

          {showExcluded ? (
            <div className="flex flex-col gap-1.5">
              {!canUseExcluded && (
                <div className="flex items-center gap-2">
                  <ProFeatureBadge />
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    Excluded keywords require an upgrade — clear them or upgrade to save.
                  </span>
                </div>
              )}
              <ChipInput
                label={`Never trigger when the ${isStory ? "reply" : isDm ? "message" : "comment"} includes:`}
                placeholder="Type a keyword to exclude"
                values={values.excluded_keywords}
                maxItems={maxExcludedKeywords}
                onUpgrade={openPlanModal}
                onChange={(next) => update("excluded_keywords", next)}
                hint={copy.excludeHint}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!canUseExcluded) {
                  openPlanModal();
                  return;
                }
                setShowExcluded(true);
              }}
              className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold underline-offset-2 hover:underline"
              style={{ color: "var(--primary)" }}
            >
              Add excluded keywords?
              {!canUseExcluded ? <ProFeatureBadge /> : <InfoIcon className="h-4 w-4" />}
            </button>
          )}
        </div>
      ) : (
        <p
          className="flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs"
          style={{ borderColor: "#F0D9A6", backgroundColor: "var(--warning-tint)", color: "var(--warning-text)" }}
        >
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
          {copy.anyNotice}
        </p>
      )}

      {isDm && (
        <div className="flex flex-col">
          <label
            htmlFor="dm_repeat_after_days"
            className="mb-1.5 text-sm font-semibold"
            style={{ color: "var(--ink)" }}
          >
            How often can one person trigger it?
          </label>
          <Select
            value={values.dm_repeat_after_days || "__once__"}
            onValueChange={(next) =>
              update("dm_repeat_after_days", next === "__once__" ? "" : next)
            }
          >
            <SelectTrigger id="dm_repeat_after_days">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DM_REPEAT_OPTIONS.map((option) => (
                <SelectItem
                  key={option.value || "__once__"}
                  value={option.value || "__once__"}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
            DMs from someone already in one of your DM Flows go to that flow instead.
          </p>
        </div>
      )}

      {!isStory && !isShare && !isDm && (
        <PublicReplySlots
          title={isLive ? "Auto-Reply to comments on the Live" : "Auto-Reply to comments on the post"}
          sendPublicReply={values.send_public_reply}
          onTogglePublicReply={(checked) => update("send_public_reply", checked)}
          publicReplyMessages={values.public_reply_messages}
          onChangeReplyAt={setReplyAt}
          publicReplySlots={publicReplySlots}
          canUsePublicReply={canUsePublicReply}
          onUpgrade={openPlanModal}
        />
      )}
    </div>
  );
}
