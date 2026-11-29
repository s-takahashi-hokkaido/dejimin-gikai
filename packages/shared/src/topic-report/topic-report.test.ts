import { describe, expect, it } from "vitest";
import {
  isTopicResponsesInsufficient,
  resolveTopicReportState,
  TOPIC_REPORT_SUFFICIENT_RESPONSES,
} from "./topic-report";

describe("isTopicResponsesInsufficient", () => {
  it("基準は10件", () => {
    expect(TOPIC_REPORT_SUFFICIENT_RESPONSES).toBe(10);
  });

  it.each([1, 2, 9])("%i 件は回答数不足", (count) => {
    expect(isTopicResponsesInsufficient(count)).toBe(true);
  });

  it.each([10, 11, 100])("%i 件は回答数不足ではない", (count) => {
    expect(isTopicResponsesInsufficient(count)).toBe(false);
  });
});

describe("resolveTopicReportState", () => {
  const version = (id: string, status: string) => ({ id, status });

  it.each(["draft", "open"])(
    "%s の議題は、バージョンや回答があってもクローズ前として扱う",
    (topicStatus) => {
      expect(
        resolveTopicReportState({
          topicStatus,
          completedResponsesCount: 3,
          versions: [version("v1", "completed")],
        })
      ).toEqual({ kind: "not_closed" });
    }
  );

  it("完了したバージョンがあれば完了（前に失敗したバージョンがあっても）", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 3,
        versions: [version("v2", "completed"), version("v1", "failed")],
      })
    ).toEqual({ kind: "completed", versionId: "v2" });
  });

  it.each(["pending", "running"])(
    "%s のバージョンがあれば作成中",
    (status) => {
      expect(
        resolveTopicReportState({
          topicStatus: "closed",
          completedResponsesCount: 3,
          versions: [version("v2", status), version("v1", "failed")],
        })
      ).toEqual({ kind: "in_progress" });
    }
  );

  it("失敗したバージョンしか無ければ失敗。試した回数を返す", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 3,
        versions: [
          version("v3", "failed"),
          version("v2", "failed"),
          version("v1", "failed"),
        ],
      })
    ).toEqual({ kind: "failed", attempts: 3 });
  });

  it("バージョンが無く、完了したインタビューも0件なら回答なし", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 0,
        versions: [],
      })
    ).toEqual({ kind: "no_responses" });
  });

  it("バージョンが無くても、完了したインタビューがあれば作成中（分析が始まるのを待っている）", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 1,
        versions: [],
      })
    ).toEqual({ kind: "in_progress" });
  });
});
