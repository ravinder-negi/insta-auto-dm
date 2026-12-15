"use client";

import { useState } from "react";
import { fieldClass } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { CloseIcon, InfoIcon, PlusIcon } from "@/components/icons";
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
        <div className="rounded-2xl border p-4" style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}>
          <div className="flex items-center justify-between gap-3">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
              {isLive ? "Auto-Reply to comments on the Live" : "Auto-Reply to comments on the post"}
              {!canUsePublicReply && <ProFeatureBadge />}
            </p>
            <label className="relative inline-flex shrink-0 cursor-pointer items-center">
              <input
                type="checkbox"
                checked={values.send_public_reply}
                onChange={(event) => {
                  if (!canUsePublicReply && event.target.checked) {
                    openPlanModal();
                    return;
                  }
                  update("send_public_reply", event.target.checked);
                }}
                className="peer sr-only"
              />
              <div className="h-6 w-11 rounded-full bg-[var(--secondary-pale)] transition-colors peer-checked:bg-[var(--success)]" />
              <div className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
            </label>
          </div>

          {values.send_public_reply && (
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
                    onClick={openPlanModal}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                    style={{ color: "var(--primary)" }}
                  >
                    <span>Unlock rotating replies</span>
                    <ProFeatureBadge />
                  </button>
                )}
              </div>

              {Array.from({ length: publicReplySlots }).map((_, index) => {
                const value = values.public_reply_messages[index] ?? "";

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
                        onChange={(event) => setReplyAt(index, event.target.value)}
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
        </div>
      )}
    </div>
  );
}

/** Add-on-Enter list of short strings, rendered as removable chips. */
function ChipInput({
  label,
  placeholder,
  values,
  maxItems,
  onUpgrade,
  onChange,
  hint,
}: {
  label: string;
  placeholder: string;
  values: string[];
  maxItems: number | null;
  onUpgrade?: () => void;
  onChange: (values: string[]) => void;
  hint?: React.ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const full = maxItems !== null && values.length >= maxItems;

  function add() {
    const value = draft.trim();
    if (!value || full) return;

    const duplicate = values.some(
      (existing) => existing.toLowerCase() === value.toLowerCase()
    );
    if (!duplicate) onChange([...values, value]);

    setDraft("");
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {label}
        </p>
        {maxItems !== null && (
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span style={{ color: full ? "var(--warning-text)" : "var(--muted)" }}>
              {values.length}/{maxItems} {maxItems === 1 ? "word" : "words"}
            </span>
            {full && onUpgrade && (
              <button
                type="button"
                onClick={onUpgrade}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:brightness-95"
              >
                Upgrade for more
              </button>
            )}
          </div>
        )}
      </div>

      <div className="relative mt-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add();
            }
          }}
          disabled={full}
          placeholder={full ? `Limit of ${maxItems} keywords reached` : placeholder}
          autoComplete="off"
          className={`${fieldClass} pr-24`}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim() || full}
          className="absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--secondary-soft-bg)] disabled:opacity-40"
          style={{ borderColor: "var(--line)", backgroundColor: "#fff", color: "var(--ink)" }}
        >
          <PlusIcon className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {values.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {values.map((value) => (
            <span
              key={value}
              className="inline-flex items-center gap-1.5 rounded-full py-1 pr-1.5 pl-3 text-xs font-bold"
              style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
            >
              {value}
              <button
                type="button"
                aria-label={`Remove ${value}`}
                onClick={() =>
                  onChange(values.filter((existing) => existing !== value))
                }
                className="flex h-4.5 w-4.5 items-center justify-center rounded-full transition-colors hover:bg-[var(--violet)]/15"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {hint && (
        <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
          {hint}
        </p>
      )}
    </div>
  );
}
