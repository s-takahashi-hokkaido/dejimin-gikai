import { describe, expect, it } from "vitest";
import {
  describeTopicReport,
  TOPIC_REPORT_STATE_LABELS,
} from "./describe-topic-report";

describe("TOPIC_REPORT_STATE_LABELS", () => {
  it("作成中・完了・失敗・回答なしの4つ", () => {
    expect(TOPIC_REPORT_STATE_LABELS).toEqual({
      in_progress: "作成中",
      completed: "完了",
      failed: "失敗",
      no_responses: "回答なし",
    });
  });
});

describe("describeTopicReport", () => {
  it("作成中は、完了したら公開されることを示す", () => {
    expect(
      describeTopicReport({ kind: "in_progress", waiting: false })
    ).toContain(
      "レポートを作成しています。完了すると、来訪者にそのまま公開されます"
    );
  });

  it("始まる前は、遅くとも次の定期実行で始まることを示す", () => {
    expect(
      describeTopicReport({ kind: "in_progress", waiting: true })
    ).toContain("遅くとも次の定期実行で始まります");
  });

  it("回答なしは、レポートを作っていないことを示す", () => {
    expect(describeTopicReport({ kind: "no_responses" })).toContain(
      "レポートは作成していません"
    );
  });

  it("自動の再実行が残っていれば、自動で作り直すことを示す", () => {
    expect(
      describeTopicReport({ kind: "failed", attempts: 1, willAutoRetry: true })
    ).toBe(
      "レポートの作成に失敗しました（1回目）。自動で作り直します（遅くとも次の定期実行で始まります）。"
    );
  });

  it("自動の再実行を使い切ったら、運営者が再実行できることを示す", () => {
    expect(
      describeTopicReport({ kind: "failed", attempts: 3, willAutoRetry: false })
    ).toBe("レポートの作成に3回失敗しました。運営者が再実行できます。");
  });

  it("完了: 9件は回答数不足、10件は不足ではない", () => {
    expect(
      describeTopicReport({ kind: "completed", sessionsCount: 9 })
    ).toContain("回答数不足");
    expect(describeTopicReport({ kind: "completed", sessionsCount: 10 })).toBe(
      "10件の回答から作成し、来訪者に公開しています。"
    );
  });

  it("完了: 回答数の記録が無ければ、件数を出さない", () => {
    expect(
      describeTopicReport({ kind: "completed", sessionsCount: null })
    ).toBe("レポートは来訪者に公開されています。");
  });
});
