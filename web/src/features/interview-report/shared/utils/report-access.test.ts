import { describe, expect, it } from "vitest";
import {
  canViewInterviewReport,
  isTopicReportPublished,
} from "./report-access";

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

  it("議案のレポートは、これまでどおり運営者の公開を見ない（会話ログ）", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "bill",
        isPublicByUser: true,
        isPublicByAdmin: false,
        isOwner: false,
      })
    ).toBe(true);
  });

  it("議題のレポートは、クローズ後に本人と運営者が公開したものだけを本人以外に見せる（K6）", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "topic",
        isPublicByUser: true,
        isPublicByAdmin: true,
        isOwner: false,
        topicClosed: true,
      })
    ).toBe(true);
  });

  it.each([
    ["オープン中（クローズ前）", { topicClosed: false }],
    ["本人が公開を許可していない", { isPublicByUser: false }],
    ["運営者が公開していない", { isPublicByAdmin: false }],
  ])("議題のレポートは、%s なら本人以外に見せない", (_, override) => {
    expect(
      canViewInterviewReport({
        subjectKind: "topic",
        isPublicByUser: true,
        isPublicByAdmin: true,
        isOwner: false,
        topicClosed: true,
        ...override,
      })
    ).toBe(false);
  });

  it("議題のレポートは、クローズの状態を渡さなければ本人以外に見せない", () => {
    expect(
      canViewInterviewReport({
        subjectKind: "topic",
        isPublicByUser: true,
        isPublicByAdmin: true,
        isOwner: false,
      })
    ).toBe(false);
  });

  it.each([
    "bill",
    "topic",
  ] as const)("本人だけの画面では、公開したレポートでも本人以外には見せない（%s）", (subjectKind) => {
    expect(
      canViewInterviewReport({
        subjectKind,
        isPublicByUser: true,
        isPublicByAdmin: true,
        isOwner: false,
        onlyOwner: true,
        topicClosed: true,
      })
    ).toBe(false);
  });
});

describe("isTopicReportPublished", () => {
  it("クローズ済み・本人の公開・運営者の公開がそろったときだけ公開", () => {
    for (const topicClosed of [true, false]) {
      for (const isPublicByUser of [true, false]) {
        for (const isPublicByAdmin of [true, false]) {
          expect(
            isTopicReportPublished({
              topicClosed,
              isPublicByUser,
              isPublicByAdmin,
            })
          ).toBe(topicClosed && isPublicByUser && isPublicByAdmin);
        }
      }
    }
  });
});
