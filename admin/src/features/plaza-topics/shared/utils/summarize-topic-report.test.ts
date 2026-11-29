import { describe, expect, it } from "vitest";
import {
  canStartTopicReportManually,
  readTopicReportSessionsCount,
  summarizeTopicReport,
} from "./summarize-topic-report";

const failed = { status: "failed" };

describe("summarizeTopicReport", () => {
  it("クローズ前は欄を出さない（null）", () => {
    expect(
      summarizeTopicReport({ state: { kind: "not_closed" }, versions: [] })
    ).toBeNull();
  });

  it("回答なし", () => {
    expect(
      summarizeTopicReport({ state: { kind: "no_responses" }, versions: [] })
    ).toEqual({ kind: "no_responses" });
  });

  it("作成中: バージョンが無ければ、始まるのを待っている", () => {
    expect(
      summarizeTopicReport({ state: { kind: "in_progress" }, versions: [] })
    ).toEqual({ kind: "in_progress", waiting: true });
  });

  it("作成中: バージョンがあれば、走っている", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "in_progress" },
        versions: [{ status: "running" }],
      })
    ).toEqual({ kind: "in_progress", waiting: false });
  });

  it("失敗: 自動の再実行が残っていれば willAutoRetry", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "failed", attempts: 2 },
        versions: [failed, failed],
      })
    ).toEqual({ kind: "failed", attempts: 2, willAutoRetry: true });
  });

  it("失敗: 3回失敗したら、自動では作り直さない", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "failed", attempts: 3 },
        versions: [failed, failed, failed],
      })
    ).toEqual({ kind: "failed", attempts: 3, willAutoRetry: false });
  });

  it("完了: 中間結果から回答数を読む", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "completed", versionId: "v1" },
        versions: [{ status: "completed" }],
        completedIntermediateResults: { sessions_count: 9 },
      })
    ).toEqual({ kind: "completed", sessionsCount: 9 });
  });
});

describe("summarizeTopicReport（取り下げた議題）", () => {
  it("作成が始まる前なら、待たずに「作成しない」にする", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "in_progress" },
        versions: [],
        withdrawn: true,
      })
    ).toEqual({ kind: "withdrawn" });
  });

  it("失敗していれば「作成しない」にする（自動でも運営者でも作り直さない）", () => {
    const summary = summarizeTopicReport({
      state: { kind: "failed", attempts: 1 },
      versions: [failed],
      withdrawn: true,
    });
    expect(summary).toEqual({ kind: "withdrawn" });
    expect(summary && canStartTopicReportManually(summary)).toBe(false);
  });

  it("取り下げる前に始まった作成は、作成中のまま出す", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "in_progress" },
        versions: [{ status: "running" }],
        withdrawn: true,
      })
    ).toEqual({ kind: "in_progress", waiting: false });
  });

  it("完了・回答なしは、取り下げていないときと同じ", () => {
    expect(
      summarizeTopicReport({
        state: { kind: "completed", versionId: "v1" },
        versions: [{ status: "completed" }],
        completedIntermediateResults: { sessions_count: 12 },
        withdrawn: true,
      })
    ).toEqual({ kind: "completed", sessionsCount: 12 });
    expect(
      summarizeTopicReport({
        state: { kind: "no_responses" },
        versions: [],
        withdrawn: true,
      })
    ).toEqual({ kind: "no_responses" });
  });
});

describe("readTopicReportSessionsCount", () => {
  it("sessions_count を返す（0件も数として返す）", () => {
    expect(readTopicReportSessionsCount({ sessions_count: 12 })).toBe(12);
    expect(readTopicReportSessionsCount({ sessions_count: 0 })).toBe(0);
  });

  it.each([
    null,
    undefined,
    "12",
    {},
    { sessions_count: "12" },
  ])("読めなければ null（%j）", (value) => {
    expect(readTopicReportSessionsCount(value)).toBeNull();
  });
});

describe("canStartTopicReportManually", () => {
  it("失敗と、始まるのを待っている作成中は、運営者が始められる", () => {
    expect(
      canStartTopicReportManually({
        kind: "failed",
        attempts: 3,
        willAutoRetry: false,
      })
    ).toBe(true);
    expect(
      canStartTopicReportManually({ kind: "in_progress", waiting: true })
    ).toBe(true);
  });

  it("走っている作成中・完了・回答なしは、始められない", () => {
    expect(
      canStartTopicReportManually({ kind: "in_progress", waiting: false })
    ).toBe(false);
    expect(
      canStartTopicReportManually({ kind: "completed", sessionsCount: 10 })
    ).toBe(false);
    expect(canStartTopicReportManually({ kind: "no_responses" })).toBe(false);
  });
});
