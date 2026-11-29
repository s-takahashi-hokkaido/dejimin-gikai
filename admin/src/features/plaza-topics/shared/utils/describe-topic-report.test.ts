import { describe, expect, it } from "vitest";
import {
  describeTopicReport,
  TOPIC_REPORT_STATE_LABELS,
} from "./describe-topic-report";

describe("TOPIC_REPORT_STATE_LABELS", () => {
  it("作成中・完了・失敗・回答なしの4つと、取り下げたため作成しない", () => {
    expect(TOPIC_REPORT_STATE_LABELS).toEqual({
      in_progress: "作成中",
      completed: "完了",
      failed: "失敗",
      no_responses: "回答なし",
      withdrawn: "作成しない",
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

describe("describeTopicReport（取り下げた議題）", () => {
  const withdrawn = { withdrawn: true };

  it("どの状態でも、来訪者に公開しているとは書かない", () => {
    for (const summary of [
      { kind: "in_progress", waiting: false },
      { kind: "no_responses" },
      { kind: "failed", attempts: 1, willAutoRetry: true },
      { kind: "completed", sessionsCount: 12 },
      { kind: "completed", sessionsCount: null },
      { kind: "withdrawn" },
    ] as const) {
      const text = describeTopicReport(summary, withdrawn);
      expect(text).not.toContain("公開しています");
      expect(text).not.toContain("公開されています");
      expect(text).not.toContain("自動で作り直します");
    }
  });

  it("完了したレポートは、作成したが公開していないことを示す", () => {
    expect(
      describeTopicReport({ kind: "completed", sessionsCount: 12 }, withdrawn)
    ).toBe(
      "12件の回答から作成しましたが、議題を取り下げたため、来訪者には公開していません。"
    );
  });

  it("作成中は、完了しても公開しないことを示す", () => {
    expect(
      describeTopicReport({ kind: "in_progress", waiting: false }, withdrawn)
    ).toBe(
      "取り下げる前に始まった作成が続いています。完了しても、来訪者には公開しません。"
    );
  });

  it("作成しない（withdrawn）は、フラグが無くても取り下げの文面にする", () => {
    expect(describeTopicReport({ kind: "withdrawn" })).toBe(
      "議題を取り下げたため、レポートは作成しません（再実行もしません）。"
    );
  });
});
