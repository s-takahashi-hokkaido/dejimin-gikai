import { describe, expect, it } from "vitest";
import { canViewInterviewReport } from "./report-access";

describe("canViewInterviewReport", () => {
  it.each([
    "bill",
    "topic",
  ] as const)("本人には、公開の設定によらず見せる（%s）", (subjectKind) => {
    for (const isPublicByUser of [true, false]) {
      expect(
        canViewInterviewReport({
          subjectKind,
          isPublicByUser,
          isOwner: true,
          onlyOwner: true,
        })
      ).toBe(true);
    }
  });

  it("議案のレポートは、公開を許可していれば本人以外にも見せる", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "bill",
        isPublicByUser: true,
        isOwner: false,
      })
    ).toBe(true);
    expect(
      canViewInterviewReport({
        subjectKind: "bill",
        isPublicByUser: false,
        isOwner: false,
      })
    ).toBe(false);
  });

  it("議題のレポートは、公開を許可していても本人以外には見せない（K6）", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "topic",
        isPublicByUser: true,
        isOwner: false,
      })
    ).toBe(false);
  });

  it("本人だけの画面では、公開したレポートでも本人以外には見せない", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "bill",
        isPublicByUser: true,
        isOwner: false,
        onlyOwner: true,
      })
    ).toBe(false);
  });
});
