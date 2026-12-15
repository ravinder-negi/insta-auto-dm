"use client";

import { useEffect, useState, useActionState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, PlusIcon, SendIcon, TrashIcon, UsersIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { PlanLimitNotice } from "@/components/billing/PlanLimitNotice";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { createBroadcast, getAudienceCount, type BroadcastFormState } from "@/features/broadcasts/actions";
import {
  BUTTON_LABEL_MAX_LENGTH,
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DEFAULT_CARD_TITLE,
  DM_MAX_LENGTH,
  MAX_BUTTONS,
  type RuleButtonValue,
} from "@/features/rules/components/wizard/shared";

type BroadcastFormat = "text" | "card";

export interface AccountOption {
  id: string;
  handle: string;
}

export function BroadcastComposeModal({
  accounts,
  onClose,
  onSent,
}: {
  accounts: AccountOption[];
  onClose: () => void;
  onSent: (count: number) => void;
}) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [format, setFormat] = useState<BroadcastFormat>("text");
  const [message, setMessage] = useState("");
  const [hasButtons, setHasButtons] = useState(false);
  const [buttons, setButtons] = useState<RuleButtonValue[]>([]);
  const [cardTitle, setCardTitle] = useState("");
  const [cardSubtitle, setCardSubtitle] = useState("");
  const [cardImageUrl, setCardImageUrl] = useState("");
  const [defaultActionUrl, setDefaultActionUrl] = useState("");
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(Boolean(accountId));
  const [prevAccountId, setPrevAccountId] = useState(accountId);
  const [isPending, startTransition] = useTransition();

  if (accountId !== prevAccountId) {
    setPrevAccountId(accountId);
    setAudienceCount(null);
    setLoadingCount(Boolean(accountId));
  }

  const [state, formAction] = useActionState<BroadcastFormState, FormData>(
    createBroadcast,
    undefined
  );

  // Fetch audience count whenever account changes.
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    getAudienceCount(accountId).then((count) => {
      if (cancelled) return;
      setAudienceCount(count);
      setLoadingCount(false);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // Notify parent on success.
  useEffect(() => {
    if (state && "ok" in state) {
      onSent(state.count);
    }
  }, [state, onSent]);

  // Close on Escape.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function selectFormat(next: BroadcastFormat) {
    if (next === format) return;
    setFormat(next);
    if (next === "card") {
      setHasButtons(true);
      if (buttons.length === 0) {
        setButtons([{ label: "", url: "" }]);
      }
      if (!cardTitle.trim()) {
        setCardTitle(DEFAULT_CARD_TITLE);
      }
    } else {
      setHasButtons(false);
      setButtons([]);
      setCardTitle("");
      setCardSubtitle("");
      setCardImageUrl("");
      setDefaultActionUrl("");
    }
  }

  function toggleTextButtons(checked: boolean) {
    setHasButtons(checked);
    if (checked) {
      if (buttons.length === 0) {
        setButtons([{ label: "", url: "" }]);
      }
      if (!cardTitle.trim()) {
        setCardTitle(DEFAULT_CARD_TITLE);
      }
    } else {
      setButtons([]);
      setCardTitle("");
    }
  }

  function updateButton(index: number, patch: Partial<RuleButtonValue>) {
    setButtons((prev) =>
      prev.map((btn, i) => (i === index ? { ...btn, ...patch } : btn))
    );
  }

  function removeButton(index: number) {
    setButtons((prev) => prev.filter((_, i) => i !== index));
  }

  const remaining = DM_MAX_LENGTH - message.length;
  const sending = isPending;
  const showButtonsEditor = format === "card" || hasButtons;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
      />

      <div
        className="animate-fade-in-up relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-[28px] border shadow-2xl"
        style={{ backgroundColor: "var(--background)", borderColor: "var(--line)" }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-6 py-4"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--ink)" }}>
              New Broadcast
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
              Sends to everyone who messaged you in the last 24 hours.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
            style={{ color: "var(--muted)" }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form
          action={(fd) => startTransition(() => formAction(fd))}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          <input type="hidden" name="format" value={format} />
          <input
            type="hidden"
            name="buttons"
            value={showButtonsEditor ? JSON.stringify(buttons) : "[]"}
          />

          {/* Account selector */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              Instagram account
            </label>
            {accounts.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                No connected accounts. Connect one first.
              </p>
            ) : (
              <Select
                name="instagram_account_id"
                value={accountId}
                onValueChange={setAccountId}
              >
                <SelectTrigger className="rounded-xl border-[var(--line)] bg-[var(--background)] px-3 py-2.5 text-sm font-medium text-[var(--ink)] dark:border-[var(--line)] dark:bg-[var(--background)] dark:text-[var(--ink)]">
                  <SelectValue placeholder="Select an account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      @{a.handle}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Audience badge */}
          <div
            className="flex items-center gap-2.5 rounded-xl border px-4 py-3"
            style={{ borderColor: "var(--line)", backgroundColor: "var(--surface-raised, #f8f8fb)" }}
          >
            <UsersIcon className="h-4 w-4 shrink-0 text-[var(--primary)]" />
            {loadingCount ? (
              <span className="text-sm" style={{ color: "var(--muted)" }}>Counting audience…</span>
            ) : audienceCount === null ? (
              <span className="text-sm" style={{ color: "var(--muted)" }}>Select an account</span>
            ) : audienceCount === 0 ? (
              <span className="text-sm" style={{ color: "var(--muted)" }}>
                No one is in your 24-hour window right now. Ask your audience to send you a DM first.
              </span>
            ) : (
              <span className="text-sm font-medium" style={{ color: "var(--ink)" }}>
                <span className="font-bold" style={{ color: "var(--primary)" }}>{audienceCount.toLocaleString()}</span>{" "}
                {audienceCount === 1 ? "person" : "people"} will receive this message
              </span>
            )}
          </div>

          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              Broadcast name
            </label>
            <input
              name="name"
              type="text"
              placeholder="e.g. Product launch announcement"
              maxLength={100}
              required
              className="rounded-xl border px-3 py-2.5 text-sm outline-none placeholder:opacity-50"
              style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
            />
          </div>

          {/* Format selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
              Format
            </span>
            <div className="grid grid-cols-2 gap-2">
              <FormatOption
                active={format === "text"}
                title="Text message"
                note="Plain DM, optionally with link buttons."
                onClick={() => selectFormat("text")}
              />
              <FormatOption
                active={format === "card"}
                title="Card"
                note="Image, heading, subtitle & buttons."
                onClick={() => selectFormat("card")}
              />
            </div>
          </div>

          {/* Text mode */}
          {format === "text" && (
            <div className="flex flex-col gap-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm" style={{ color: "var(--ink)" }}>
                <input
                  type="checkbox"
                  checked={hasButtons}
                  onChange={(e) => toggleTextButtons(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                Add link buttons under the message
              </label>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                    Message
                    {hasButtons && (
                      <span className="ml-1 font-normal normal-case" style={{ color: "var(--muted)" }}>
                        (optional)
                      </span>
                    )}
                  </label>
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: remaining < 50 ? "var(--danger)" : "var(--muted)" }}
                  >
                    {remaining}
                  </span>
                </div>
                <textarea
                  name="message"
                  rows={4}
                  maxLength={DM_MAX_LENGTH}
                  placeholder="Hi! We just launched something for you…"
                  required={!hasButtons}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="resize-none rounded-xl border px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:opacity-50"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                />
                {hasButtons && (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Messages up to 160 characters ride directly on the button card. Longer messages are sent right before the card.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Card mode fields */}
          {format === "card" && (
            <div
              className="flex flex-col gap-4 rounded-2xl border border-dashed p-4"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                    Card heading *
                  </label>
                  <span className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>
                    {cardTitle.length}/{CARD_TITLE_MAX_LENGTH}
                  </span>
                </div>
                <input
                  name="card_title"
                  type="text"
                  required
                  maxLength={CARD_TITLE_MAX_LENGTH}
                  value={cardTitle}
                  onChange={(e) => setCardTitle(e.target.value)}
                  placeholder="Tap the button below 👇"
                  className="rounded-xl border px-3 py-2.5 text-sm outline-none placeholder:opacity-50"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                  Card image URL (optional)
                </label>
                <input
                  name="card_image_url"
                  type="url"
                  value={cardImageUrl}
                  onChange={(e) => setCardImageUrl(e.target.value)}
                  placeholder="https://... (public image URL)"
                  className="rounded-xl border px-3 py-2.5 text-sm outline-none placeholder:opacity-50"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                    Card subtitle (optional)
                  </label>
                  <span className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>
                    {cardSubtitle.length}/{CARD_SUBTITLE_MAX_LENGTH}
                  </span>
                </div>
                <textarea
                  name="card_subtitle"
                  rows={2}
                  maxLength={CARD_SUBTITLE_MAX_LENGTH}
                  value={cardSubtitle}
                  onChange={(e) => setCardSubtitle(e.target.value)}
                  placeholder="Explore our new collection"
                  className="resize-none rounded-xl border px-3 py-2.5 text-sm outline-none placeholder:opacity-50"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                  Card tap link (optional)
                </label>
                <input
                  name="default_action_url"
                  type="url"
                  value={defaultActionUrl}
                  onChange={(e) => setDefaultActionUrl(e.target.value)}
                  placeholder="https://your-link.com"
                  className="rounded-xl border px-3 py-2.5 text-sm outline-none placeholder:opacity-50"
                  style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                />
              </div>
            </div>
          )}

          {/* Buttons editor */}
          {showButtonsEditor && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                  Buttons (up to {MAX_BUTTONS})
                </span>
              </div>

              {buttons.map((button, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-2.5 rounded-xl border p-3.5"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: "var(--ink)" }}>
                      Button #{index + 1}
                    </span>
                    {(format === "text" || buttons.length > 1) && (
                      <button
                        type="button"
                        aria-label={`Remove button ${index + 1}`}
                        onClick={() => removeButton(index)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-red-50 hover:text-red-600"
                        style={{ color: "var(--muted)" }}
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      required
                      maxLength={BUTTON_LABEL_MAX_LENGTH}
                      value={button.label}
                      onChange={(e) => updateButton(index, { label: e.target.value })}
                      placeholder="Button label (e.g. Shop now)"
                      aria-label={`Button ${index + 1} label`}
                      className="w-full rounded-xl border px-3 py-2 pr-14 text-sm outline-none placeholder:opacity-50"
                      style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs tabular-nums" style={{ color: "var(--muted)" }}>
                      {button.label.length}/{BUTTON_LABEL_MAX_LENGTH}
                    </span>
                  </div>

                  <input
                    type="url"
                    required
                    value={button.url}
                    onChange={(e) => updateButton(index, { url: e.target.value })}
                    placeholder="https://your-link.com"
                    aria-label={`Button ${index + 1} link`}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none placeholder:opacity-50"
                    style={{ borderColor: "var(--line)", backgroundColor: "var(--background)", color: "var(--ink)" }}
                  />
                </div>
              ))}

              {buttons.length < MAX_BUTTONS && (
                <button
                  type="button"
                  onClick={() => setButtons((prev) => [...prev, { label: "", url: "" }])}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors hover:bg-black/4"
                  style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  Add {buttons.length > 0 ? "another " : "a "}button
                </button>
              )}
            </div>
          )}

          {/* Error */}
          {state && "error" in state && (
            <PlanLimitNotice
              error={state.error}
              code={state.code}
              className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-tint-faint)] px-4 py-3 text-sm font-semibold text-[var(--danger-deep)]"
            />
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={onClose} className={secondaryButtonClass}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || accounts.length === 0 || audienceCount === 0}
              className={primaryButtonClass}
            >
              {sending ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <SendIcon className="h-4 w-4" />
              )}
              {sending ? "Sending…" : "Send broadcast"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function FormatOption({
  active,
  title,
  note,
  onClick,
}: {
  active: boolean;
  title: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-colors hover:bg-black/4"
      style={
        active
          ? { borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)" }
          : { borderColor: "var(--line)", backgroundColor: "var(--background)" }
      }
    >
      <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
        <span
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2"
          style={
            active
              ? { borderColor: "var(--primary)", backgroundColor: "var(--primary)" }
              : { borderColor: "#C9C3D6" }
          }
        >
          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
        {title}
      </span>
      <span className="text-xs" style={{ color: "var(--muted)" }}>
        {note}
      </span>
    </button>
  );
}
