"use client";

import { PlusIcon } from "@/components/icons";
import { ProFeatureBadge } from "@/components/billing/ProFeatureBadge";
import { useBilling } from "@/components/billing/BillingProvider";
import type { FlowStepInput } from "@/features/flows/actions";
import type { LinkInBioOptions } from "@/types";
import {
  FULL_EXAMPLE_STEP_COUNT,
  FlowHelpPopover,
  buildExampleFlow,
} from "./FlowHelpModal";
import { StepEditor } from "./FlowStepEditor";
import { emptyStep } from "./shared";
import { removeStepAt } from "./stepOps";

export function StepsStep({
  steps,
  onChange,
  linkInBio,
}: {
  steps: FlowStepInput[];
  onChange: (steps: FlowStepInput[]) => void;
  linkInBio?: LinkInBioOptions;
}) {
  const { currentPlan, openPlanModal } = useBilling();
  const maxSteps = currentPlan ? currentPlan.limits.max_flow_steps : null;
  const atStepLimit = maxSteps !== null && steps.length >= maxSteps;
  const exampleFlow = buildExampleFlow(currentPlan?.limits);
  const usesStarterExample = exampleFlow.length < FULL_EXAMPLE_STEP_COUNT;

  function updateStep(index: number, patch: Partial<FlowStepInput>) {
    onChange(steps.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  }

  function addStep() {
    if (atStepLimit) {
      openPlanModal();
      return;
    }
    onChange([...steps, emptyStep()]);
  }

  function removeStep(index: number) {
    onChange(removeStepAt(steps, index));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs" style={{ color: "var(--muted)" }}>
          Define the sequence of DMs this flow sends, one at a time.
          <FlowHelpPopover
            onUseExample={() => onChange(exampleFlow)}
            usesStarterExample={usesStarterExample}
            exampleStepCount={exampleFlow.length}
          />
        </p>
        <div className="flex items-center gap-2.5">
          {maxSteps !== null && (
            <span
              className="text-xs font-semibold"
              style={{ color: atStepLimit ? "var(--warning-text)" : "var(--muted)" }}
            >
              {steps.length}/{maxSteps} {maxSteps === 1 ? "step" : "steps"}
            </span>
          )}
          <button
            type="button"
            onClick={addStep}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold hover:underline"
            style={{ color: "var(--primary)" }}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add step
            {atStepLimit && <ProFeatureBadge />}
          </button>
        </div>
      </div>

      {steps.map((step, index) => (
        <StepEditor
          key={index}
          index={index}
          step={step}
          stepCount={steps.length}
          linkInBio={linkInBio}
          onChange={(patch) => updateStep(index, patch)}
          onRemove={() => removeStep(index)}
        />
      ))}
    </div>
  );
}
