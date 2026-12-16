"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, InfoIcon } from "@/components/icons";
import type { FlowStepInput } from "@/features/flows/actions";
import type { PlanLimits } from "@/types";
import { emptyStep } from "./shared";

/** The guide-or-demo flow shown in the help diagram, ready to drop into the
 *  builder. Options target 1-based step numbers, matching IntentTarget. */
const FULL_EXAMPLE_FLOW: FlowStepInput[] = [
  {
    ...emptyStep(),
    message_text:
      "Hey! 👋 Thanks for your interest. Are you looking for our free guide, or a demo?",
    expects_reply: true,
    options: [
      { label: "Free guide", target_step_order: 2 },
      { label: "Demo", target_step_order: 3 },
    ],
  },
  {
    ...emptyStep(),
    message_text: "Awesome — here's the free guide. Grab it below 👇",
    button_card_title: "Tap the button below 👇",
    buttons: [{ label: "Download guide", url: "https://your-link.com/guide" }],
  },
  {
    ...emptyStep(),
    message_text: "Great! Drop your email and we'll send a demo link.",
    expects_reply: true,
    collects_email: true,
  },
];

export const FULL_EXAMPLE_STEP_COUNT = FULL_EXAMPLE_FLOW.length;

/** Builds an example flow that fits the user's current plan limits so clicking
 *  "Use this example" always produces a saveable flow. */
export function buildExampleFlow(limits?: PlanLimits | null): FlowStepInput[] {
  if (!limits) return FULL_EXAMPLE_FLOW;

  const canMultiStep = limits.max_flow_steps === null || limits.max_flow_steps >= 2;
  const canThreeSteps = limits.max_flow_steps === null || limits.max_flow_steps >= 3;
  const canButtons = Boolean(limits.allow_flow_buttons);
  const canOptions = Boolean(limits.allow_flow_options);
  const canBranching = Boolean(limits.allow_flow_branching);
  const canEmailCapture = Boolean(limits.allow_flow_email_capture);

  if (canThreeSteps && canOptions && canEmailCapture && canButtons) {
    return FULL_EXAMPLE_FLOW;
  }

  const guideStep: FlowStepInput = canButtons
    ? {
        ...emptyStep(),
        message_text: "Awesome — here's the free guide. Grab it below 👇",
        button_card_title: "Tap the button below 👇",
        buttons: [{ label: "Download guide", url: "https://your-link.com/guide" }],
      }
    : {
        ...emptyStep(),
        message_text:
          "Awesome — here's the free guide: https://your-link.com/guide",
      };

  if (!canMultiStep || (!canOptions && !canBranching)) {
    return [guideStep];
  }

  return [
    canOptions
      ? {
          ...emptyStep(),
          message_text:
            "Hey! 👋 Thanks for commenting. Want me to send you the free guide?",
          expects_reply: true,
          options: [{ label: "Yes, send guide", target_step_order: 2 }],
        }
      : {
          ...emptyStep(),
          message_text:
            "Hey! 👋 Thanks for commenting. Reply YES and I'll send you the free guide!",
          expects_reply: true,
          intent_map: { yes: 2 },
        },
    guideStep,
  ];
}

/** Info icon by the intro line; on click it opens a modal with a visual
 *  branching-flow diagram, so a first-time builder sees the shape, not just a
 *  wall of text. */
export function FlowHelpPopover({
  onUseExample,
  usesStarterExample,
  exampleStepCount,
}: {
  onUseExample: () => void;
  usesStarterExample: boolean;
  exampleStepCount: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="How to build a flow"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-4 w-4 items-center justify-center rounded-full transition-colors hover:text-[var(--primary)]"
        style={{ color: "var(--muted-soft)" }}
      >
        <InfoIcon className="h-4 w-4" />
      </button>

      {open && (
        <FlowHelpModal
          onClose={() => setOpen(false)}
          usesStarterExample={usesStarterExample}
          exampleStepCount={exampleStepCount}
          onUseExample={() => {
            onUseExample();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

const CONNECTOR = "#CFC6F5";

function FlowHelpModal({
  onClose,
  onUseExample,
  usesStarterExample,
  exampleStepCount,
}: {
  onClose: () => void;
  onUseExample: () => void;
  usesStarterExample: boolean;
  exampleStepCount: number;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-[rgba(21,19,28,0.5)] backdrop-blur-[3px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="How flows work"
        className="animate-fade-in-up relative flex max-h-[90vh] w-full max-w-[460px] flex-col overflow-y-auto rounded-[28px] bg-white p-6 shadow-[0_50px_90px_-30px_rgba(21,19,28,0.6)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-extrabold tracking-tight" style={{ color: "var(--ink)" }}>
              How a flow works
            </h3>
            <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
              A flow is a chain of DMs. Each step sends one message; its reply
              decides which step comes next.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors hover:bg-black/4"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <span
            className="rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
          >
            💬 Someone comments your keyword
          </span>
          <Connector />

          <DiagramNode n={1} title="“Guide or demo?”" tag="Ask options" />

          {/* Split: step 1's reply branches to two steps. */}
          <div className="relative grid w-full grid-cols-2">
            <BranchArm side="left" label="Taps “Free guide”">
              <DiagramNode n={2} title="Send the guide" tag="Button · Ends" />
            </BranchArm>
            <BranchArm side="right" label="Taps “Demo”">
              <DiagramNode n={3} title="Ask for their email" tag="Collect email · Ends" />
            </BranchArm>
          </div>
        </div>

        <div
          className="mt-6 rounded-2xl p-4 text-xs leading-relaxed"
          style={{ backgroundColor: "var(--bg)", color: "var(--muted)" }}
        >
          <span className="font-semibold" style={{ color: "var(--ink)" }}>
            To build this:
          </span>{" "}
          On step 1, set <b>What happens next → Ask options</b> and point each
          option at a step. Give steps 2 and 3 their message, then set them to{" "}
          <b>End here</b>.
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onUseExample}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: "var(--primary)" }}
          >
            Use this example
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-6 text-sm font-semibold"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            Close
          </button>
        </div>
        <p className="mt-2 text-center text-[11px]" style={{ color: "var(--muted-soft)" }}>
          {usesStarterExample
            ? `Inserts a ${exampleStepCount}-step starter flow matching your current plan limits.`
            : "Replaces your current steps — edit the text and link after."}
        </p>
      </div>
    </div>,
    document.body
  );
}

/** A short vertical line between diagram nodes. */
function Connector() {
  return <span className="h-5 w-0.5" style={{ backgroundColor: CONNECTOR }} />;
}

/** One side of step 1's branch: the elbow line down to a child node, plus the
 *  label on the edge that leads there. */
function BranchArm({
  side,
  label,
  children,
}: {
  side: "left" | "right";
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex flex-col items-center px-1.5 pt-5">
      {/* Vertical drop into this child. */}
      <span
        className="absolute top-0 left-1/2 h-5 w-0.5 -translate-x-1/2"
        style={{ backgroundColor: CONNECTOR }}
      />
      {/* Horizontal bar: inner half only, so the two arms meet at the centre. */}
      <span
        className={`absolute top-0 h-0.5 ${side === "left" ? "left-1/2 right-0" : "left-0 right-1/2"}`}
        style={{ backgroundColor: CONNECTOR }}
      />
      <span
        className="mb-2 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

function DiagramNode({
  n,
  title,
  tag,
}: {
  n: number;
  title: string;
  tag: string;
}) {
  return (
    <div
      className="flex w-full items-start gap-2.5 rounded-2xl border bg-white p-3"
      style={{ borderColor: "var(--line)" }}
    >
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
        style={{ backgroundColor: "var(--tint)", color: "var(--primary)" }}
      >
        {n}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
          {title}
        </span>
        <span
          className="w-fit rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ backgroundColor: "var(--neutral-tint)", color: "var(--neutral-text)" }}
        >
          {tag}
        </span>
      </span>
    </div>
  );
}
