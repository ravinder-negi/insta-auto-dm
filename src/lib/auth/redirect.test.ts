import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it("keeps valid relative paths with query and hash", () => {
    expect(safeRedirectPath("/dashboard/rules?new=1#top")).toBe("/dashboard/rules?new=1#top");
    expect(safeRedirectPath("/")).toBe("/");
  });

  it("falls back for non-strings, empty strings, and non-slash prefixes", () => {
    expect(safeRedirectPath(null)).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("dashboard")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("https://evil.com/phish")).toBe(DEFAULT_AFTER_LOGIN);
  });

  it("blocks protocol-relative, backslash, and control-character bypasses", () => {
    expect(safeRedirectPath("//evil.com")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("/\\evil.com")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("/\t/evil.com")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeRedirectPath("/\n/evil.com")).toBe(DEFAULT_AFTER_LOGIN);
  });
});
