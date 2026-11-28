import { describe, expect, it } from "vitest";
import { canChangeReportVisibility } from "./report-visibility-permission";

describe("canChangeReportVisibility", () => {
  it("運営者は切り替えられる", () => {
    expect(canChangeReportVisibility("admin")).toBe(true);
  });

  it.each([
    "legislator",
    "candidate",
  ] as const)("%s は切り替えられない（不利な回答を隠せないように）", (role) => {
    expect(canChangeReportVisibility(role)).toBe(false);
  });
});
