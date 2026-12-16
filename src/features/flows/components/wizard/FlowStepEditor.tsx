"use client";

import type { ComponentType } from "react";
import { fieldClass } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import {
  ChatIcon,
  PaperclipIcon,
  PlusIcon,
  ShareIcon,
  TrashIcon,
} from "@/components/icons";
import { AttachmentEditor } from "@/features/automation/components/AttachmentEditor";
import { ButtonListEditor } from "@/features/automation/components/ButtonListEditor";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { useBilling } from "@/components/billing/BillingProvider";
import type { FlowStepInput } from "@/features/flows/actions";
import type { LinkInBioOptions } from "@/types";
import {
  CARD_TITLE_MAX_LENGTH,
  MAX_FOLLOWUP_DELAY_HOURS,
  MESSAGE_MAX_LENGTH,
} from "./shared";

type NextMode = "end" | "branch" | "options" | "email";

const NEXT_MODES: { value: NextMode; label: string; hint: string }[] = [
  { value: "end", label: "End here", hint: "No reply needed" },
  { value: "branch", label: "Wait & branch", hint: "Route by yes / no" },
  { value: "options", label: "Ask options", hint: "Numbered choices" },
  { value: "email", label: "Collect email", hint: "Save as a lead" },
];

/** Editor card for a single step in the Flow wizard. */
export function StepEditor({
  index,
  step,
  stepCount,
  linkInBio,
  onChange,
  onRemove,
}: {
  index: number;
  step: FlowStepInput;
  stepCount: number;
  linkInBio?: LinkInBioOptions;
  onChange: (patch: Partial<FlowStepInput>) => void;
  onRemove: () => void;
}) {
  const { currentPlan, openPlanModal } = useBilling();
  const canButtons = currentPlan ? Boolean(currentPlan.limits.allow_flow_buttons) : true;
  const canAttachments = currentPlan ? Boolean(currentPlan.limits.allow_flow_attachments) : true;
  const canBranching = currentPlan ? Boolean(currentPlan.limits.allow_flow_branching) : true;
  const canOptions = currentPlan ? Boolean(currentPlan.limits.allow_flow_options) : true;
  const canEmailCapture = currentPlan ? Boolean(currentPlan.limits.allow_flow_email_capture) : true;
  const canFollowups = currentPlan ? Boolean(currentPlan.limits.allow_flow_followups) : true;

  const otherSteps = Array.from({ length: stepCount }, (_, i) => i + 1).filter(
    (n) => n !== index + 1
  );

  // One DM can carry buttons OR a single attachment, never both — an
  // explicit, exclusive choice instead of letting both be filled in
  // silently. Derived straight from the step's own data, same rule the
  // edge function enforces when sending.
  // attachment_type (not just the URL) marks "attachment" mode — otherwise
  // picking it before typing a URL would have nothing to key the choice on
  // and the UI would snap straight back to "No extra".
  const contentType: "none" | "buttons" | "attachment" = step.buttons.length
    ? "buttons"
    : step.attachment_url || step.attachment_type
      ? "attachment"
      : "none";

  function selectContentType(type: "none" | "buttons" | "attachment") {
    if (type === "buttons") {
      onChange({
        attachment_url: null,
        attachment_type: null,
        buttons: step.buttons.length ? step.buttons : [{ label: "", url: "" }],
      });
      return;
    }

    onChange({
      buttons: [],
      button_card_title: "",
      ...(type === "attachment"
        ? { attachment_type: step.attachment_type ?? "image" }
        : { attachment_url: null, attachment_type: null }),
    });
  }

  // "What happens next" collapses the old stack of checkboxes (wait / collect
  // email / numbered options) into one exclusive choice, derived straight
  // from the step's data so it stays in sync on edit.
  const nextMode: NextMode = !step.expects_reply
    ? "end"
    : step.collects_email
      ? "email"
      : step.options.length > 0
        ? "options"
        : "branch";

  function selectNextMode(mode: NextMode) {
    if (mode === "end") {
      onChange({ expects_reply: false });
      return;
    }
    if (mode === "branch") {
      onChange({ expects_reply: true, collects_email: false, options: [] });
      return;
    }
    if (mode === "options") {
      onChange({
        expects_reply: true,
        collects_email: false,
        options: step.options.length
          ? step.options
          : [{ label: "", target_step_order: null }],
      });
      return;
    }
    onChange({ expects_reply: true, collects_email: true, options: [] });
  }

  // Shared across every "wait for a reply" mode — the no-reply nudge.
  const followupBox = (
    <div className="rounded-xl border px-3.5 py-3" style={{ borderColor: "var(--line)" }}>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={step.followup_enabled}
          onChange={(event) => {
            if (!canFollowups && event.target.checked) {
              openPlanModal();
              return;
            }
            onChange({ followup_enabled: event.target.checked });
          }}
          className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
        />
        <span>
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
            <span>Send a follow-up if there&apos;s no reply</span>
            {!canFollowups && <ProFeatureBadge />}
          </span>
          <span className="mt-0.5 block text-xs" style={{ color: "var(--muted)" }}>
            A background sweep checks every 15 minutes and nudges anyone who
            hasn&apos;t replied after the delay below. Sent at most once per
            person for this step.
          </span>
        </span>
      </label>

      {step.followup_enabled && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor={`followup-delay-${index}`} className="text-sm font-medium" style={{ color: "var(--ink)" }}>
              Wait
            </label>
            <input
              id={`followup-delay-${index}`}
              type="number"
              min={1}
              max={MAX_FOLLOWUP_DELAY_HOURS}
              step={1}
              value={step.followup_delay_hours ?? ""}
              onChange={(event) =>
                onChange({
                  followup_delay_hours: event.target.value
                    ? Number(event.target.value)
                    : null,
                })
              }
              className={`${fieldClass} w-24`}
            />
            <span className="text-sm" style={{ color: "var(--muted)" }}>
              hours, then send:
            </span>
          </div>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Up to {MAX_FOLLOWUP_DELAY_HOURS} hours. A longer delay can&apos;t be
            saved.
          </p>
          <textarea
            required={step.followup_enabled}
            rows={2}
            maxLength={MESSAGE_MAX_LENGTH}
            value={step.followup_message ?? ""}
            onChange={(event) => onChange({ followup_message: event.target.value })}
            placeholder="Still there? Reply and I'll pick up where we left off 👋"
            className={`${fieldClass} resize-y`}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--line)" }}>
      <div className="mb-2.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--muted)" }}>
          <span
            className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
            style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
          >
            {index + 1}
          </span>
          Step {index + 1}
        </span>
        {stepCount > 1 && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove step ${index + 1}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-tint)]"
            style={{ color: "var(--danger-strong)" }}
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <SectionHeader icon={ChatIcon} title="Write the message" hint="The DM this step sends." />
      <textarea
        required
        rows={3}
        maxLength={MESSAGE_MAX_LENGTH}
        value={step.message_text}
        onChange={(event) => onChange({ message_text: event.target.value })}
        placeholder="Message this step sends..."
        className={`${fieldClass} resize-y`}
      />

      <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
        <SectionHeader
          icon={PaperclipIcon}
          title="Add buttons or an attachment"
          hint="Optional — one or the other, never both."
        />
      </div>
      <div className="inline-flex rounded-full border p-0.5" style={{ borderColor: "var(--line)" }}>
        {(
          [
            { value: "none", label: "No extra" },
            { value: "buttons", label: "Buttons" },
            { value: "attachment", label: "Attachment" },
          ] as const
        ).map((option) => {
          const isLocked =
            (option.value === "buttons" && !canButtons) ||
            (option.value === "attachment" && !canAttachments);
          const active = contentType === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                if (isLocked && !active) {
                  openPlanModal();
                  return;
                }
                selectContentType(option.value);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
              style={
                active
                  ? { backgroundColor: "var(--primary)", color: "#fff" }
                  : { color: "var(--muted)" }
              }
            >
              <span>{option.label}</span>
              {isLocked && <ProFeatureBadge />}
            </button>
          );
        })}
      </div>

      {contentType === "attachment" && (
        <div className="mt-2.5">
          <AttachmentEditor
            attachmentType={(step.attachment_type ?? "image") as NonNullable<FlowStepInput["attachment_type"]>}
            attachmentUrl={step.attachment_url ?? ""}
            onTypeChange={(next) => onChange({ attachment_type: next })}
            onUrlChange={(next) => onChange({ attachment_url: next || null })}
            linkInBio={linkInBio}
            urlPlaceholder="Attachment URL — https://..."
            showSizeHint
          />
        </div>
      )}

      {contentType === "buttons" && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-col">
            <label
              htmlFor={`step-card-title-${index}`}
              className="mb-1.5 text-sm font-semibold"
              style={{ color: "var(--ink)" }}
            >
              Card heading for long messages
            </label>
            <input
              id={`step-card-title-${index}`}
              value={step.button_card_title ?? ""}
              onChange={(event) => onChange({ button_card_title: event.target.value })}
              maxLength={CARD_TITLE_MAX_LENGTH}
              placeholder="Tap the button below 👇"
              className={fieldClass}
            />
          </div>

          <ButtonListEditor
            buttons={step.buttons}
            onChange={(next) => onChange({ buttons: next })}
            linkInBio={linkInBio}
            fullWidthAddButton={false}
          />
        </div>
      )}

      <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
        <SectionHeader
          icon={ShareIcon}
          title="What happens next"
          hint="Choose how the flow continues after this message."
        />
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {NEXT_MODES.map((mode) => {
          const active = nextMode === mode.value;
          const isLocked =
            (mode.value === "branch" && !canBranching) ||
            (mode.value === "options" && !canOptions) ||
            (mode.value === "email" && !canEmailCapture);
          return (
            <button
              key={mode.value}
              type="button"
              onClick={() => {
                if (isLocked && !active) {
                  openPlanModal();
                  return;
                }
                selectNextMode(mode.value);
              }}
              className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                isLocked && !active ? "opacity-75" : ""
              }`}
              style={
                active
                  ? { borderColor: "var(--primary)", backgroundColor: "var(--tint-faint)" }
                  : { borderColor: "var(--line)", backgroundColor: "#fff" }
              }
            >
              <span
                className="flex flex-wrap items-center gap-1.5 text-sm font-semibold"
                style={{ color: active ? "var(--primary)" : "var(--ink)" }}
              >
                <span>{mode.label}</span>
                {isLocked && <ProFeatureBadge />}
              </span>
              <span className="text-[11px] leading-tight" style={{ color: "var(--muted)" }}>
                {mode.hint}
              </span>
            </button>
          );
        })}
      </div>

      {nextMode === "end" && (
        <p className="mt-3 rounded-xl px-3.5 py-3 text-xs" style={{ backgroundColor: "var(--bg)", color: "var(--muted)" }}>
          The flow stops here. The person gets this message and nothing more
          — unless another step points back to this one.
        </p>
      )}

      {nextMode === "branch" && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            We read their reply and send them to a step based on what they
            say.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <IntentTarget
              label="If reply sounds like YES"
              value={step.intent_map.yes}
              options={otherSteps}
              onChange={(value) =>
                onChange({ intent_map: { ...step.intent_map, yes: value } })
              }
            />
            <IntentTarget
              label="If reply sounds like NO"
              value={step.intent_map.no}
              options={otherSteps}
              onChange={(value) =>
                onChange({ intent_map: { ...step.intent_map, no: value } })
              }
            />
            <IntentTarget
              label="Anything else (fallback)"
              value={step.intent_map.default}
              options={otherSteps}
              onChange={(value) =>
                onChange({ intent_map: { ...step.intent_map, default: value } })
              }
            />
          </div>
          {followupBox}
        </div>
      )}

      {nextMode === "options" && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            The numbered list is added to your message automatically. A reply
            matches by number, or by typing the option&apos;s label.
          </p>
          <div className="flex flex-col gap-2">
            {step.options.map((option, optionIndex) => (
              <div key={optionIndex} className="flex items-center gap-2">
                <span className="flex h-9 w-6 shrink-0 items-center justify-center text-xs font-semibold" style={{ color: "var(--muted-soft)" }}>
                  {optionIndex + 1}
                </span>
                <input
                  value={option.label}
                  onChange={(event) =>
                    onChange({
                      options: step.options.map((o, i) =>
                        i === optionIndex ? { ...o, label: event.target.value } : o
                      ),
                    })
                  }
                  placeholder="Option label, e.g. Pro"
                  className={`${fieldClass} flex-1`}
                />
                <div className="w-36 shrink-0">
                  <IntentTarget
                    label=""
                    value={option.target_step_order ?? undefined}
                    options={otherSteps}
                    onChange={(value) =>
                      onChange({
                        options: step.options.map((o, i) =>
                          i === optionIndex
                            ? { ...o, target_step_order: value ?? null }
                            : o
                        ),
                      })
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      options: step.options.filter((_, i) => i !== optionIndex),
                    })
                  }
                  aria-label={`Remove option ${optionIndex + 1}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-tint)]"
                  style={{ color: "var(--danger-strong)" }}
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  options: [...step.options, { label: "", target_step_order: null }],
                })
              }
              className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold hover:underline"
              style={{ color: "var(--primary)" }}
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Add option
            </button>
          </div>
          {followupBox}
        </div>
      )}

      {nextMode === "email" && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            The reply is saved as a lead. Invalid replies are re-prompted
            automatically.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <IntentTarget
              label="After a valid email is collected"
              value={step.intent_map.yes}
              options={otherSteps}
              onChange={(value) => onChange({ intent_map: { yes: value } })}
            />
          </div>
          {followupBox}
        </div>
      )}
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  hint,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
}) {
  return (
    <div className="mb-2">
      <span className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--ink)" }}>
        <span
          className="flex h-6 w-6 items-center justify-center rounded-lg"
          style={{ backgroundColor: "var(--tint)", color: "var(--primary)" }}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
        {title}
      </span>
      {hint && (
        <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function IntentTarget({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number | undefined;
  options: number[];
  onChange: (value: number | undefined) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium" style={{ color: "var(--muted)" }}>
        {label}
      </label>
      <Select
        value={value !== undefined ? String(value) : "__end__"}
        onValueChange={(next) =>
          onChange(next === "__end__" ? undefined : Number(next))
        }
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__end__">End flow</SelectItem>
          {options.map((stepNumber) => (
            <SelectItem key={stepNumber} value={String(stepNumber)}>
              Go to step {stepNumber}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
