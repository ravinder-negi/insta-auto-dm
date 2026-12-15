import { describe, expect, it } from "vitest";
import { escapeIlikePattern, pageRange, parsePageParam } from "./pagination";

describe("parsePageParam", () => {
  it("returns 1 for invalid/missing values and parses positive integers", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-3")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("4")).toBe(4);
    expect(parsePageParam(["3", "9"])).toBe(3);
  });
});

describe("pageRange", () => {
  it("computes inclusive Supabase ranges", () => {
    expect(pageRange(1, 20)).toEqual({ from: 0, to: 19 });
    expect(pageRange(2, 20)).toEqual({ from: 20, to: 39 });
  });
});

describe("escapeIlikePattern", () => {
  it("escapes wildcards and strips PostgREST filter punctuation", () => {
    expect(escapeIlikePattern("alice%_(test),")).toBe("alice\\%\\_ test");
  });
});
