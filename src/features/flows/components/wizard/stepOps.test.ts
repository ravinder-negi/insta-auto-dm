import { describe, expect, it } from "vitest";
import type { FlowStepInput } from "@/features/flows/actions";
import { isValidStepTarget, removeStepAt } from "./stepOps";

function makeStep(order: number, overrides: Partial<FlowStepInput> = {}): FlowStepInput {
  return {
    step_order: order,
    message_text: `Step ${order}`,
    expects_reply: false,
    collects_email: false,
    intent_map: {},
    options: [],
    attachment_url: null,
    attachment_type: null,
    followup_enabled: false,
    followup_delay_hours: null,
    followup_message: null,
    buttons: [],
    button_card_title: null,
    ...overrides,
  };
}

describe("removeStepAt", () => {
  it("shifts later branch targets down and clears targets pointing to the removed step", () => {
    const steps = [
      makeStep(1, {
        expects_reply: true,
        intent_map: { yes: 2, no: 3, default: 4 },
        options: [
          { label: "A", target_step_order: 2 },
          { label: "B", target_step_order: 4 },
        ],
      }),
      makeStep(2),
      makeStep(3),
      makeStep(4),
    ];

    const result = removeStepAt(steps, 1); // remove step 2

    expect(result.map((s) => s.step_order)).toEqual([1, 2, 3]);
    expect(result[0].intent_map).toEqual({ no: 2, default: 3 });
    expect(result[0].options).toEqual([
      { label: "A", target_step_order: null },
      { label: "B", target_step_order: 3 },
    ]);
  });
});

describe("isValidStepTarget", () => {
  it("accepts integer targets in 1..stepCount and rejects out-of-range values", () => {
    expect(isValidStepTarget(1, 3)).toBe(true);
    expect(isValidStepTarget(3, 3)).toBe(true);
    expect(isValidStepTarget(0, 3)).toBe(false);
    expect(isValidStepTarget(4, 3)).toBe(false);
    expect(isValidStepTarget(1.5, 3)).toBe(false);
    expect(isValidStepTarget(null, 3)).toBe(false);
  });
});
