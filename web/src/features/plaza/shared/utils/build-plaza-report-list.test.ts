import { describe, expect, it } from "vitest";
import type { PlazaReportListRow } from "../types/plaza-topic-report";
import { toPlazaReportListItem } from "./build-plaza-report-list";

const row = (
  overrides: Partial<PlazaReportListRow> = {}
): PlazaReportListRow => ({
  id: "11111111-1111-4111-8111-111111111111",
  title: "冬の除雪をどう進めるか",
  author_display_name: "札幌太郎",
  author_role: "legislator",
  author_faction_name: "市民の会",
  opened_at: "2026-11-01T00:00:00.000Z",
  closed_at: "2026-11-20T00:00:00.000Z",
  responses_count: 12,
  report_version_statuses: ["completed"],
  total_count: 1,
  ...overrides,
});

describe("toPlazaReportListItem", () => {
  it("カードに作成者・実施期間・回答数を出す", () => {
    expect(toPlazaReportListItem(row())).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      title: "冬の除雪をどう進めるか",
      author: {
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      },
      openedAt: "2026-11-01T00:00:00.000Z",
      closedAt: "2026-11-20T00:00:00.000Z",
      status: "completed",
      responsesCount: 12,
      badge: null,
    });
  });

  it("9件は「回答数不足」、10件はバッジなし（境界）", () => {
    expect(toPlazaReportListItem(row({ responses_count: 9 }))?.badge).toBe(
      "insufficient"
    );
    expect(
      toPlazaReportListItem(row({ responses_count: 10 }))?.badge
    ).toBeNull();
  });

  it("回答0件でバージョンが無ければ「回答なし」", () => {
    expect(
      toPlazaReportListItem(
        row({ responses_count: 0, report_version_statuses: [] })
      )
    ).toMatchObject({
      status: "no_responses",
      responsesCount: 0,
      badge: "no_responses",
    });
  });

  it.each([
    [["running"], "in_progress"],
    [["pending", "failed"], "in_progress"],
    [[], "in_progress"],
    [["failed", "failed", "failed"], "failed"],
    [["completed", "failed"], "completed"],
  ])("バージョンの状態 %j は %s", (statuses, expected) => {
    expect(
      toPlazaReportListItem(
        row({ responses_count: 3, report_version_statuses: statuses })
      )?.status
    ).toBe(expected);
  });

  it("バージョンの状態が null でも読める", () => {
    expect(
      toPlazaReportListItem(row({ report_version_statuses: null }))?.status
    ).toBe("in_progress");
  });

  it("候補者は会派の代わりに候補者として出す", () => {
    expect(
      toPlazaReportListItem(
        row({ author_role: "candidate", author_faction_name: null })
      )?.author
    ).toEqual({
      displayName: "札幌太郎",
      role: "candidate",
      factionName: null,
    });
  });

  it.each([
    ["作成者の名前が無い", { author_display_name: null }],
    ["作成者の名前が空白だけ", { author_display_name: "  " }],
    ["オープン日時が無い", { opened_at: null }],
    ["クローズ日時が無い", { closed_at: null }],
  ])("%s行はカードにしない", (_, overrides) => {
    expect(toPlazaReportListItem(row(overrides))).toBeNull();
  });
});
