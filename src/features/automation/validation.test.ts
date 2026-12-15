import { describe, expect, it } from "vitest";
import {
  automationButtonsArraySchema,
  flowStepsArraySchema,
  isHttpsUrl,
  parseJsonStringArray,
} from "./validation";

describe("isHttpsUrl", () => {
  it("accepts valid https URLs and rejects http/javascript/whitespace", () => {
    expect(isHttpsUrl("https://example.com/path?a=1")).toBe(true);
    expect(isHttpsUrl("http://example.com")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpsUrl("https://example.com/with space")).toBe(false);
    expect(isHttpsUrl("")).toBe(false);
  });
});

describe("parseJsonStringArray", () => {
  it("trims, dedupes case-insensitively, and rejects non-arrays", () => {
    expect(parseJsonStringArray('["Link", " link ", "DM", ""]', "bad")).toEqual({
      ok: true,
      items: ["Link", "DM"],
    });
    expect(parseJsonStringArray('{"not":"array"}', "bad")).toEqual({
      ok: false,
      error: "bad",
    });
    expect(parseJsonStringArray("[123]", "bad")).toEqual({
      ok: false,
      error: "bad",
    });
  });
});

describe("automationButtonsArraySchema", () => {
  it("validates labels and caps to 3 buttons", () => {
    const valid = automationButtonsArraySchema.safeParse([
      { label: "One", url: "https://a.com" },
      { label: "Two", url: "https://b.com" },
      { label: "Three", url: "https://c.com" },
      { label: "Four", url: "https://d.com" },
    ]);
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data).toHaveLength(3);

    const tooLong = automationButtonsArraySchema.safeParse([
      { label: "123456789012345678901", url: "https://a.com" },
    ]);
    expect(tooLong.success).toBe(false);
  });
});

describe("flowStepsArraySchema", () => {
  it("rejects empty arrays, missing messages, and oversized follow-up delays", () => {
    expect(flowStepsArraySchema.safeParse([]).success).toBe(false);
    expect(flowStepsArraySchema.safeParse([{ message_text: "  " }]).success).toBe(false);

    const badDelay = flowStepsArraySchema.safeParse([
      {
        message_text: "Hello",
        expects_reply: true,
        followup_enabled: true,
        followup_delay_hours: 25,
        followup_message: "Reminder",
      },
    ]);
    expect(badDelay.success).toBe(false);

    const good = flowStepsArraySchema.safeParse([{ message_text: "Hello there!" }]);
    expect(good.success).toBe(true);
  });
});
