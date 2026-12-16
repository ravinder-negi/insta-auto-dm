"use client";

import { useRef, useState } from "react";
import { fieldClass } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { DmAttachmentUpload } from "@/components/ui/DmAttachmentUpload";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { useBilling } from "@/components/billing/BillingProvider";
import {
  LinkInBioPicker,
  type LinkInBioProductOption,
} from "@/components/ui/LinkInBioPicker";
import { AttachmentEditor } from "@/features/automation/components/AttachmentEditor";
import { ButtonListEditor } from "@/features/automation/components/ButtonListEditor";
import type { DmAttachmentKind } from "@/lib/storage/uploadRules";
import type { LinkInBioOptions } from "@/types";
import {
  ClockIcon,
  EmojiIcon,
  MailIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/icons";
import {
  CARD_SUBTITLE_MAX_LENGTH,
  CARD_TITLE_MAX_LENGTH,
  DELAY_UNITS,
  DM_MAX_LENGTH,
  MAX_TOTAL_DELAY_SECONDS,
  delayToSeconds,
  type RuleWizardValues,
  type UpdateValue,
} from "./shared";
import {
  AttachmentInfoTooltip,
  PreDmCard,
  SendModeOption,
} from "./MessageStepParts";
import { RuleFollowupsSection } from "./RuleFollowupsSection";

const HAS_URL_PATTERN = /https?:\/\/[^\s]+/;
const LINE = "var(--line)";
const MUTED = "var(--muted)";
const INK = "var(--ink)";
const ACCENT = "var(--primary)";

const QUICK_EMOJI = [
  "😀", "😍", "🔥", "🙌", "🎉", "✨", "👍", "🙏",
  "💜", "📩", "🚀", "💡", "✅", "👀", "💬", "🎁",
];

export function MessageStep({
  values,
  update,
  linkInBio,
}: {
  values: RuleWizardValues;
  update: UpdateValue;
  linkInBio?: LinkInBioOptions;
}) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachmentInfoOpen, setAttachmentInfoOpen] = useState(false);
  const dmRef = useRef<HTMLTextAreaElement>(null);
  const { currentPlan, openPlanModal } = useBilling();
  const canFollowGate = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_follow_gate)
    : true;
  const canEmailCapture = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_email_capture)
    : true;
  const canButtons = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_buttons)
    : true;
  const canCard = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_card)
    : true;
  const canAttachments = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_attachments)
    : true;
  const canFollowups = currentPlan
    ? Boolean(currentPlan.limits.allow_rule_followups)
    : true;

  function insertEmoji(emoji: string) {
    const textarea = dmRef.current;
    const at = textarea?.selectionStart ?? values.dm_message.length;
    const next = `${values.dm_message.slice(0, at)}${emoji}${values.dm_message.slice(
      at
    )}`.slice(0, DM_MAX_LENGTH);
    update("dm_message", next);
    setEmojiOpen(false);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(at + emoji.length, at + emoji.length);
    });
  }

  // One DM can carry buttons OR a single attachment, never both — this is
  // an explicit, exclusive choice rather than the attachment field silently
  // disappearing once a button is added. Derived once from whatever's
  // already saved, so revisiting the step doesn't reset it.
  const [contentType, setContentType] = useState<"none" | "buttons" | "attachment">(() =>
    values.dm_buttons.length > 0
      ? "buttons"
      : values.attachment_url.trim()
        ? "attachment"
        : "none"
  );
  const hasButtons = contentType === "buttons";

  function selectContentType(type: "none" | "buttons" | "attachment") {
    if (type === "buttons") {
      update("attachment_url", "");
      update("attachment_type", "image");
      if (values.dm_buttons.length === 0) {
        update("dm_buttons", [{ label: "", url: "" }]);
      }
      // The heading field only shows for cards; a text message with buttons
      // still needs a non-empty one to save.
      if (!values.dm_button_card_title.trim()) {
        update("dm_button_card_title", "Tap the button below 👇");
      }
    } else {
      update("dm_buttons", []);
      update("dm_button_card_title", "");
      update("dm_card_subtitle", "");
      update("dm_default_action_url", "");
      if (type === "none") {
        update("attachment_url", "");
        update("attachment_type", "image");
      }
    }
    setContentType(type);
  }

  // Local to this step — purely which fields show. Derived once from
  // whatever's already saved, so revisiting the step doesn't reset it.
  const [sendMode, setSendMode] = useState<"message" | "template">(() =>
    values.dm_card_subtitle.trim() || values.dm_default_action_url.trim()
      ? "template"
      : "message"
  );
  const isTemplate = sendMode === "template";

  function selectSendMode(mode: "message" | "template") {
    if (mode === "message") {
      // Subtitle and tap-link are meaningless without a real authored card —
      // clear them so they don't silently ride along if buttons stay on.
      // Card image stays: it applies with buttons in either mode.
      update("dm_card_subtitle", "");
      update("dm_default_action_url", "");
    } else {
      // Template cards carry their text in the subtitle, not a separate
      // DM — clear it so a stale value can't get sent as a duplicate bubble.
      update("dm_message", "");
    }
    setSendMode(mode);
  }

  // The two states above collapse into one user-facing choice. Text may carry
  // buttons (hasButtons); a card always does; an attachment excludes buttons.
  const format: "text" | "card" | "attachment" = isTemplate
    ? "card"
    : contentType === "attachment"
      ? "attachment"
      : "text";

  function selectFormat(next: "text" | "card" | "attachment") {
    if (next === format) return;
    selectSendMode(next === "card" ? "template" : "message");
    if (next === "attachment") selectContentType("attachment");
    else if (next === "card") {
      if (contentType !== "buttons") selectContentType("buttons");
    } else selectContentType("none");
  }

  // Buttons ride on a card, which fits a heading plus a subtitle and no more.
  const messageMax =
    format === "text" && hasButtons
      ? CARD_TITLE_MAX_LENGTH + CARD_SUBTITLE_MAX_LENGTH
      : DM_MAX_LENGTH;

  const delaySeconds = delayToSeconds(values.send_delay_value, values.send_delay_unit);
  const delayTooLong = delaySeconds > MAX_TOTAL_DELAY_SECONDS;

  const delayValue = Number(values.send_delay_value);
  const delayLabel = Number.isFinite(delayValue) && delayValue > 0 ? delayValue : 1;
  const delayUnitLabel =
    DELAY_UNITS.find((unit) => unit.value === values.send_delay_unit)?.label ??
    "Minute";

  function applyProductToCard(product: LinkInBioProductOption) {
    update("dm_button_card_title", product.name.slice(0, CARD_TITLE_MAX_LENGTH));
    update(
      "dm_card_subtitle",
      (product.description ?? "").slice(0, CARD_SUBTITLE_MAX_LENGTH)
    );
    update("attachment_url", product.image_url ?? "");
    update("dm_default_action_url", product.product_url ?? "");
    if (product.product_url) {
      const nextButtons = values.dm_buttons.length
        ? values.dm_buttons.map((b, i) =>
            i === 0
              ? {
                  label: b.label.trim() ? b.label : "View product",
                  url: product.product_url!,
                }
              : b
          )
        : [{ label: "View product", url: product.product_url }];
      update("dm_buttons", nextButtons);
    }
  }

  return (
    <div className="flex flex-col gap-7">
      <div>
        <p className="text-sm font-semibold" style={{ color: INK }}>
          Set a time delay
          <span style={{ color: ACCENT }} aria-hidden="true">
            {" "}
            *
          </span>
        </p>
        <div className="mt-2 flex gap-2.5">
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={values.send_delay_value}
            onChange={(event) => update("send_delay_value", event.target.value)}
            // A rule always waits at least one unit, so an emptied or zeroed
            // field snaps back instead of silently meaning "send instantly".
            onBlur={(event) => {
              const amount = Number(event.target.value);
              if (!Number.isFinite(amount) || amount < 1) {
                update("send_delay_value", "1");
              }
            }}
            aria-label="Delay amount"
            className={`${fieldClass} flex-1`}
          />
          <div className="w-36">
            <Select
              value={values.send_delay_unit}
              onValueChange={(next) =>
                update(
                  "send_delay_unit",
                  next as RuleWizardValues["send_delay_unit"]
                )
              }
            >
              <SelectTrigger aria-label="Delay unit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DELAY_UNITS.map((unit) => (
                  <SelectItem key={unit.value} value={unit.value}>
                    {unit.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs" style={{ color: MUTED }}>
          <ClockIcon className="h-3.5 w-3.5 shrink-0" />
          {`We'll wait ${delayLabel} ${delayUnitLabel.toLowerCase()}${
            delayLabel === 1 ? "" : "s"
          } after someone triggers this automation before sending the first DM. Minimum is 1, maximum is 23 hours.`}
        </p>
        {delayTooLong && (
          <p className="mt-1.5 text-xs" style={{ color: "var(--danger-strong)" }}>
            The time delay can be at most 23 hours.
          </p>
        )}
      </div>

      <div className="border-t pt-6" style={{ borderColor: LINE }}>
        <p className="text-sm font-semibold" style={{ color: INK }}>
          Ask for something first (optional)
        </p>
        <p className="mt-1 text-xs" style={{ color: MUTED }}>
          Hold the primary DM back until they follow you or hand over their
          email. Leave both off to send it straight away.
        </p>

        <div className="mt-3 flex flex-col gap-3">
          <PreDmCard
            icon={<UserIcon className="h-4 w-4" />}
            title="Ask them to follow you first"
            note="Commenters who don't follow you yet get this message instead. The primary DM is sent once they follow."
            checked={values.require_follow}
            proBadge={!canFollowGate}
            onChange={(checked) => {
              if (!canFollowGate && checked) {
                openPlanModal();
                return;
              }
              update("require_follow", checked);
            }}
          >
            <label
              htmlFor="rule_follow_prompt_message"
              className="mb-1.5 block text-sm font-semibold"
              style={{ color: INK }}
            >
              Message asking them to follow
            </label>
            <textarea
              id="rule_follow_prompt_message"
              rows={3}
              maxLength={DM_MAX_LENGTH}
              value={values.follow_prompt_message}
              onChange={(event) =>
                update("follow_prompt_message", event.target.value)
              }
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
              Use <code>{"{profile_link}"}</code> to insert a link to your
              profile.
            </p>
          </PreDmCard>

          <PreDmCard
            icon={<MailIcon className="h-4 w-4" />}
            title="Ask for their email first"
            note="Commenters get this message and reply with their email. It's saved as a lead, then the primary DM goes out automatically."
            checked={values.collect_email}
            proBadge={!canEmailCapture}
            onChange={(checked) => {
              if (!canEmailCapture && checked) {
                openPlanModal();
                return;
              }
              update("collect_email", checked);
            }}
          >
            <label
              htmlFor="rule_email_prompt_message"
              className="mb-1.5 block text-sm font-semibold"
              style={{ color: INK }}
            >
              Message asking for their email
            </label>
            <textarea
              id="rule_email_prompt_message"
              rows={3}
              maxLength={DM_MAX_LENGTH}
              value={values.email_prompt_message}
              onChange={(event) =>
                update("email_prompt_message", event.target.value)
              }
              className={fieldClass}
            />
          </PreDmCard>
        </div>
      </div>

      <div className="border-t pt-6" style={{ borderColor: LINE }}>
        <p className="text-sm font-semibold" style={{ color: INK }}>
          The primary DM
        </p>
        <p className="mt-1 text-xs" style={{ color: MUTED }}>
          Pick how this DM looks. Instagram allows just one message per comment, so each DM is a single format.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <SendModeOption
            active={format === "text"}
            title="Text message"
            note="A plain DM. Optionally add up to 3 link buttons."
            onClick={() => selectFormat("text")}
          />
          <SendModeOption
            active={format === "card"}
            title="Card"
            note="Image, heading, subtitle and buttons — like a product card."
            proBadge={!canCard}
            onClick={() => {
              if (!canCard && format !== "card") {
                openPlanModal();
                return;
              }
              selectFormat("card");
            }}
          />
          <SendModeOption
            active={format === "attachment"}
            title="Attachment"
            note="One image, video, audio clip or file, sent on its own."
            proBadge={!canAttachments}
            onClick={() => {
              if (!canAttachments && format !== "attachment") {
                openPlanModal();
                return;
              }
              selectFormat("attachment");
            }}
          />
        </div>

        {format === "text" && (
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm" style={{ color: INK }}>
            <input
              type="checkbox"
              checked={hasButtons}
              onChange={(event) => {
                if (!canButtons && event.target.checked) {
                  openPlanModal();
                  return;
                }
                selectContentType(event.target.checked ? "buttons" : "none");
              }}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Add link buttons under the message</span>
            {!canButtons && <ProFeatureBadge />}
          </label>
        )}

        <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-dashed p-4" style={{ borderColor: "var(--secondary-border)" }}>
          {format === "text" && (
            <div className="flex flex-col">
              <label htmlFor="rule_dm_message" className="mb-1.5 text-sm font-semibold" style={{ color: INK }}>
                DM content
                {hasButtons && (
                  <span className="font-normal" style={{ color: "var(--muted-soft)" }}>
                    {" "}
                    (optional)
                  </span>
                )}
              </label>

              <div
                className="rounded-xl border transition-all duration-200 focus-within:border-[var(--primary)]"
                style={{ borderColor: LINE }}
              >
                <textarea
                  id="rule_dm_message"
                  ref={dmRef}
                  rows={6}
                  maxLength={messageMax}
                  value={values.dm_message}
                  onChange={(event) => update("dm_message", event.target.value)}
                  placeholder="Hey there! Thanks for commenting 🙌 Here's the link I mentioned ⬇️"
                  className="w-full resize-y rounded-t-xl bg-transparent px-3.5 py-2.5 text-sm outline-none placeholder:text-[var(--muted-soft)]"
                />
                <div className="relative flex items-center justify-between px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((value) => !value)}
                    aria-label="Insert emoji"
                    aria-expanded={emojiOpen}
                    className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
                    style={{ color: "var(--muted-soft)" }}
                  >
                    <EmojiIcon className="h-4.5 w-4.5" />
                  </button>
                  <span className="text-xs" style={{ color: "var(--muted-soft)" }}>
                    {values.dm_message.length}/{messageMax}
                  </span>

                  {emojiOpen && (
                    <div
                      className="animate-fade-in-up absolute bottom-10 left-0 z-20 grid w-56 grid-cols-8 gap-1 rounded-xl border bg-white p-2 shadow-xl"
                      style={{ borderColor: LINE }}
                    >
                      {QUICK_EMOJI.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          className="rounded-md py-1 text-base transition-colors hover:bg-black/5"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {hasButtons && (
                <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
                  With buttons, your message is limited to {messageMax}{" "}
                  characters — Instagram shows it on a card with the buttons
                  attached. Longer text can&apos;t carry real buttons.
                </p>
              )}

              {HAS_URL_PATTERN.test(values.dm_message) && (
                <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
                  Links are sent as plain text — Instagram turns them into a
                  tappable link for the recipient.
                </p>
              )}
            </div>
          )}

          {hasButtons && isTemplate && (
            <div className="flex flex-col">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="rule_card_title" className="text-sm font-semibold" style={{ color: INK }}>
                  Card heading
                  <span style={{ color: ACCENT }} aria-hidden="true">
                    {" "}
                    *
                  </span>
                </label>
                <LinkInBioPicker
                  options={linkInBio}
                  mode="product-card"
                  onSelectProduct={applyProductToCard}
                />
              </div>
              <div className="relative">
                <input
                  id="rule_card_title"
                  value={values.dm_button_card_title}
                  onChange={(event) =>
                    update("dm_button_card_title", event.target.value)
                  }
                  maxLength={CARD_TITLE_MAX_LENGTH}
                  placeholder="Tap the button below 👇"
                  className={`${fieldClass} pr-16`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs" style={{ color: "var(--muted-soft)" }}>
                  {values.dm_button_card_title.length}/{CARD_TITLE_MAX_LENGTH}
                </span>
              </div>
              <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
                {isTemplate
                  ? "The card's bold headline, shown above the buttons."
                  : "Instagram shows buttons on a card. A short DM above rides on that card as its heading; a longer one is sent first, and the card below uses this heading instead."}
              </p>
            </div>
          )}

          {hasButtons && isTemplate && (
            <div className="flex flex-col">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="rule_card_image" className="text-sm font-semibold" style={{ color: INK }}>
                  Card image (optional)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <DmAttachmentUpload
                    kind="image"
                    onUploaded={(url) => update("attachment_url", url)}
                  />
                  <LinkInBioPicker
                    options={linkInBio}
                    mode="image"
                    onSelectUrl={(url) => update("attachment_url", url)}
                  />
                </div>
              </div>
              <p className="mb-1.5 text-xs" style={{ color: MUTED }}>
                Shown at the top of the card, above the heading — not sent as
                a separate message. Applies with buttons either way, even in
                Message mode.
              </p>
              <input
                id="rule_card_image"
                value={values.attachment_url}
                onChange={(event) =>
                  update("attachment_url", event.target.value)
                }
                placeholder="https://... (public image URL)"
                aria-label="Card image URL"
                className={fieldClass}
              />
            </div>
          )}

          {hasButtons && isTemplate && (
            <>
              <div className="flex flex-col">
                <label htmlFor="rule_card_subtitle" className="mb-1.5 text-sm font-semibold" style={{ color: INK }}>
                  Card subtitle (optional)
                </label>
                <div
                  className="rounded-xl border transition-all duration-200 focus-within:border-[var(--primary)]"
                  style={{ borderColor: LINE }}
                >
                  <textarea
                    id="rule_card_subtitle"
                    rows={3}
                    value={values.dm_card_subtitle}
                    onChange={(event) =>
                      update("dm_card_subtitle", event.target.value)
                    }
                    maxLength={CARD_SUBTITLE_MAX_LENGTH}
                    placeholder="Explore our catalog"
                    className="w-full resize-y rounded-xl bg-transparent px-3.5 py-2.5 text-sm outline-none placeholder:text-[var(--muted-soft)]"
                  />
                  <span className="block px-3.5 pb-2 text-right text-xs" style={{ color: "var(--muted-soft)" }}>
                    {values.dm_card_subtitle.length}/{CARD_SUBTITLE_MAX_LENGTH}
                  </span>
                </div>
                <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
                  Your message, shown as a caption line under the heading.
                </p>
              </div>

              <div className="flex flex-col">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="rule_default_action_url" className="text-sm font-semibold" style={{ color: INK }}>
                    Open this link when the card is tapped (optional)
                  </label>
                  <LinkInBioPicker
                    options={linkInBio}
                    mode="url"
                    onSelectUrl={(url) => update("dm_default_action_url", url)}
                  />
                </div>
                <input
                  id="rule_default_action_url"
                  value={values.dm_default_action_url}
                  onChange={(event) =>
                    update("dm_default_action_url", event.target.value)
                  }
                  placeholder="https://your-link.com"
                  className={fieldClass}
                />
                <p className="mt-1.5 text-xs" style={{ color: MUTED }}>
                  Makes the whole card tappable, not just its buttons. Leave
                  blank to require a button tap.
                </p>
              </div>
            </>
          )}

          {hasButtons && (
            <ButtonListEditor
              buttons={values.dm_buttons}
              onChange={(next) => update("dm_buttons", next)}
              linkInBio={linkInBio}
              showHeader
            />
          )}

          {contentType === "attachment" && (
            <AttachmentEditor
              attachmentType={(values.attachment_type || "image") as DmAttachmentKind}
              attachmentUrl={values.attachment_url}
              onTypeChange={(next) => update("attachment_type", next)}
              onUrlChange={(next) => update("attachment_url", next)}
              linkInBio={linkInBio}
              pickerInline
              header={
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: INK }}>
                      Attachment
                      <AttachmentInfoTooltip
                        open={attachmentInfoOpen}
                        onShow={() => setAttachmentInfoOpen(true)}
                        onHide={() => setAttachmentInfoOpen(false)}
                      />
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <DmAttachmentUpload
                        kind={(values.attachment_type || "image") as DmAttachmentKind}
                        onUploaded={(url) => update("attachment_url", url)}
                      />
                      {values.attachment_type === "image" && (
                        <LinkInBioPicker
                          options={linkInBio}
                          mode="image"
                          onSelectUrl={(url) => update("attachment_url", url)}
                        />
                      )}
                    </div>
                  </div>
                  <p className="mt-1 mb-2 text-xs" style={{ color: MUTED }}>
                    Sent on its own — Instagram can&apos;t send text and an
                    attachment in the same message. To send text, use a Text
                    message instead; links in it are tappable automatically.
                  </p>
                </>
              }
            />
          )}

          <div className="rounded-xl p-3.5" style={{ backgroundColor: "var(--bg)" }}>
            <p className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: INK }}>
              <ShieldIcon className="h-4 w-4 shrink-0" />
              Account safety
            </p>
            <p className="mt-1 text-xs" style={{ color: MUTED }}>
              Auto-replies on comments rotate between the wordings you wrote on
              the previous step, so not everyone sees the same text. Keep your
              DM wording human and your automation inside Instagram&apos;s
              messaging limits.
            </p>
          </div>
        </div>
      </div>

      <RuleFollowupsSection
        followups={values.followups}
        delaySeconds={delaySeconds}
        canFollowups={canFollowups}
        onUpgrade={openPlanModal}
        onChange={(next) => update("followups", next)}
      />

    </div>
  );
}
