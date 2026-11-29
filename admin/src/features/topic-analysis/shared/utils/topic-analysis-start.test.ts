import { describe, expect, it } from "vitest";
import {
  decideTopicAnalysisStart,
  isTopicAnalysisVersionStale,
  TOPIC_ANALYSIS_AUTO_RETRIES,
  TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS,
  TOPIC_ANALYSIS_STALE_MINUTES,
} from "./topic-analysis-start";

const failed = { status: "failed" };

describe("decideTopicAnalysisStart", () => {
  it("自動の再実行は2回まで（最初の1回と合わせて3回）", () => {
    expect(TOPIC_ANALYSIS_AUTO_RETRIES).toBe(2);
    expect(TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS).toBe(3);
  });

  it.each([
    "auto",
    "manual",
  ] as const)("%s: バージョンが無ければ始める", (mode) => {
    expect(decideTopicAnalysisStart([], mode)).toBe("start");
  });

  it.each([
    "auto",
    "manual",
  ] as const)("%s: 完了したバージョンがあれば作り直さない", (mode) => {
    expect(
      decideTopicAnalysisStart([failed, { status: "completed" }], mode)
    ).toBe("already_completed");
  });

  it.each([
    ["auto", "pending"],
    ["auto", "running"],
    ["manual", "pending"],
    ["manual", "running"],
  ] as const)("%s: %s のバージョンがあれば二重に始めない", (mode, status) => {
    expect(decideTopicAnalysisStart([failed, { status }], mode)).toBe(
      "in_progress"
    );
  });

  it("auto: 失敗が2回までなら、もう一度始める", () => {
    expect(decideTopicAnalysisStart([failed], "auto")).toBe("start");
    expect(decideTopicAnalysisStart([failed, failed], "auto")).toBe("start");
  });

  it("auto: 3回失敗したら、もう始めない（運営者の再実行を待つ）", () => {
    expect(decideTopicAnalysisStart([failed, failed, failed], "auto")).toBe(
      "attempts_exhausted"
    );
  });

  it("manual: 自動の再実行を使い切った後も始められる", () => {
    expect(
      decideTopicAnalysisStart([failed, failed, failed, failed], "manual")
    ).toBe("start");
  });
});

describe("isTopicAnalysisVersionStale", () => {
  const now = new Date("2026-12-01T03:00:00Z");
  const minutesAgo = (minutes: number) =>
    new Date(now.getTime() - minutes * 60 * 1000).toISOString();

  it("基準は120分", () => {
    expect(TOPIC_ANALYSIS_STALE_MINUTES).toBe(120);
  });

  it.each([
    "pending",
    "running",
  ])("%s のまま120分以上更新が無ければ、止まったとみなす", (status) => {
    expect(
      isTopicAnalysisVersionStale({ status, updated_at: minutesAgo(120) }, now)
    ).toBe(true);
    expect(
      isTopicAnalysisVersionStale({ status, updated_at: minutesAgo(119) }, now)
    ).toBe(false);
  });

  it.each([
    "completed",
    "failed",
  ])("%s のバージョンは、古くても止まったとみなさない", (status) => {
    expect(
      isTopicAnalysisVersionStale(
        { status, updated_at: minutesAgo(60 * 24) },
        now
      )
    ).toBe(false);
  });
});
