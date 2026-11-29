import { describe, expect, it } from "vitest";
import {
  formatPlazaTopicPeriod,
  formatPlazaTopicSchedule,
} from "./format-plaza-topic-schedule";

describe("formatPlazaTopicSchedule", () => {
  it("オープン中は締め切り日を出す（日本時間の日付）", () => {
    expect(
      formatPlazaTopicSchedule({
        status: "open",
        // 日本時間では 2026年12月29日(火) 0時
        closesAt: "2026-12-28T15:00:00.000Z",
        closedAt: null,
      })
    ).toBe("2026年12月29日(火) 締め切り");
  });

  it("クローズ済みは、締め切りではなくクローズした日を出す", () => {
    expect(
      formatPlazaTopicSchedule({
        status: "closed",
        closesAt: "2026-12-28T03:00:00.000Z",
        closedAt: "2026-12-20T03:00:00.000Z",
      })
    ).toBe("2026年12月20日(日) に受付終了");
  });

  it("日付が読めなければ、日付を省く", () => {
    expect(
      formatPlazaTopicSchedule({
        status: "open",
        closesAt: "not-a-date",
        closedAt: null,
      })
    ).toBe("受付中");
    expect(
      formatPlazaTopicSchedule({
        status: "closed",
        closesAt: "2026-12-28T03:00:00.000Z",
        closedAt: null,
      })
    ).toBe("受付終了");
  });
});

describe("formatPlazaTopicPeriod", () => {
  it("オープンした日からクローズした日まで（日本時間の日付）", () => {
    expect(
      formatPlazaTopicPeriod({
        // 日本時間では 2026年11月2日(月) 8時
        openedAt: "2026-11-01T23:00:00.000Z",
        closedAt: "2026-11-20T03:00:00.000Z",
      })
    ).toBe("2026年11月2日(月)〜2026年11月20日(金)");
  });

  it("どちらかの日付が読めなければ、読める方だけを出す", () => {
    expect(
      formatPlazaTopicPeriod({
        openedAt: "2026-11-01T03:00:00.000Z",
        closedAt: null,
      })
    ).toBe("2026年11月1日(日)〜");
    expect(
      formatPlazaTopicPeriod({
        openedAt: "not-a-date",
        closedAt: "2026-11-20T03:00:00.000Z",
      })
    ).toBe("〜2026年11月20日(金)");
    expect(
      formatPlazaTopicPeriod({ openedAt: "not-a-date", closedAt: null })
    ).toBe("");
  });
});
