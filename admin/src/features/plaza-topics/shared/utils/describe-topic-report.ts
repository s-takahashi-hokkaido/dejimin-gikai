import {
  isTopicResponsesInsufficient,
  TOPIC_REPORT_SUFFICIENT_RESPONSES,
} from "@dejimin-gikai/shared/topic-report";

/**
 * 管理画面の議題詳細に出す、レポートの状態（P9。機能設計 §5-1・§6）
 *
 * 作成中・完了・失敗・回答なしの4つ。クローズしていない議題にはレポートの欄を出さない。
 */
export type TopicReportSummary =
  | {
      kind: "in_progress";
      /** まだ始まっていない（バージョンが無い）。クローズ直後か、作成を始める前にサーバーが止まった */
      waiting: boolean;
    }
  | { kind: "no_responses" }
  | {
      kind: "failed";
      /** これまでに試した回数 */
      attempts: number;
      /** 自動の再実行（K9）がまだ残っているか */
      willAutoRetry: boolean;
    }
  | {
      kind: "completed";
      /** 分析に含めた、クローズ時点で完了したインタビューの数。記録が無い古い版は null */
      sessionsCount: number | null;
    };

/** 状態の表示名 */
export const TOPIC_REPORT_STATE_LABELS: Record<
  TopicReportSummary["kind"],
  string
> = {
  in_progress: "作成中",
  completed: "完了",
  failed: "失敗",
  no_responses: "回答なし",
};

/** 状態の説明文 */
export function describeTopicReport(summary: TopicReportSummary): string {
  switch (summary.kind) {
    case "in_progress":
      return summary.waiting
        ? "クローズした時点で完了していた回答から、レポートを作成します。作成が始まるのを待っています（遅くとも次の定期実行で始まります）。完了すると、来訪者にそのまま公開されます。"
        : "クローズした時点で完了していた回答から、レポートを作成しています。完了すると、来訪者にそのまま公開されます。";
    case "no_responses":
      return "クローズした時点で完了した回答が無かったため、レポートは作成していません。来訪者には「回答なし」と表示されます。";
    case "failed":
      return summary.willAutoRetry
        ? `レポートの作成に失敗しました（${summary.attempts}回目）。自動で作り直します（遅くとも次の定期実行で始まります）。`
        : `レポートの作成に${summary.attempts}回失敗しました。運営者が再実行できます。`;
    case "completed":
      if (summary.sessionsCount === null) {
        return "レポートは来訪者に公開されています。";
      }
      return isTopicResponsesInsufficient(summary.sessionsCount)
        ? `${summary.sessionsCount}件の回答から作成し、来訪者に公開しています。回答が${TOPIC_REPORT_SUFFICIENT_RESPONSES}件に満たないため、来訪者には「回答数不足」と表示されます。`
        : `${summary.sessionsCount}件の回答から作成し、来訪者に公開しています。`;
  }
}
