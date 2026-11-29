import { describe, expect, it } from "vitest";
import { resolveInterviewMode } from "./resolve-interview-mode";

describe("resolveInterviewMode", () => {
  it.each([
    "loop",
    "bulk",
    null,
    undefined,
  ] as const)("議題は設定（%s）によらず loop", (mode) => {
    expect(resolveInterviewMode("topic", mode)).toBe("loop");
  });

  it.each(["loop", "bulk"] as const)("議案は設定のまま（%s）", (mode) => {
    expect(resolveInterviewMode("bill", mode)).toBe(mode);
  });

  it("議案で設定が無ければ loop", () => {
    expect(resolveInterviewMode("bill", null)).toBe("loop");
  });

  it("対象が分からないときも設定のまま", () => {
    expect(resolveInterviewMode(null, "bulk")).toBe("bulk");
    expect(resolveInterviewMode(null, undefined)).toBe("loop");
  });
});
