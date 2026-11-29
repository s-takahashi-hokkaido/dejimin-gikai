/**
 * AIインタビュー広場の議題のレポート（論点分析）に関する、web と admin で共通の判定
 *
 * 仕様: docs/20261112_2009_AIインタビュー広場_機能設計.md §6-3、
 * docs/20261113_2018_AIインタビュー広場_プロンプト設計.md §6-3・§7。
 * admin の論点分析（P8）・自動レポート（P9）と、web のレポートの表示（P10）が同じ関数を使う。
 */

/**
 * 回答数が足りているとみなす、完了したインタビューの数（設定値。実装タスク分割 §1）
 *
 * これより少ないレポートは「回答数不足」として扱う（公開はする。設計思想 2-9）。
 */
export const TOPIC_REPORT_SUFFICIENT_RESPONSES = 10;

/**
 * 回答数不足か（完了したインタビューが TOPIC_REPORT_SUFFICIENT_RESPONSES 件未満）
 *
 * 0件はレポートを作らない（「回答なし」）ので、呼び出し側で先に分けること。
 */
export function isTopicResponsesInsufficient(
  completedSessionsCount: number
): boolean {
  return completedSessionsCount < TOPIC_REPORT_SUFFICIENT_RESPONSES;
}

/** レポートの状態を決めるのに使う、論点分析のバージョン（status は topic_analysis_versions.status） */
export type TopicReportVersionLike = {
  id: string;
  status: string;
};

/**
 * 議題のレポートの状態（機能設計 §6-1。admin の議題詳細と、web のレポートの表示で使う）
 *
 * - not_closed: クローズしていない（レポートはまだ作らない。設計思想 2-5）
 * - no_responses: クローズ時点で完了したインタビューが0件。分析しない（「回答なし」）
 * - in_progress: 作成中（分析が走っている、または始まるのを待っている）
 * - completed: 完了。versionId のレポートを出す
 * - failed: 失敗したバージョンしか無い。attempts はこれまでに試した回数
 */
export type TopicReportState =
  | { kind: "not_closed" }
  | { kind: "no_responses" }
  | { kind: "in_progress" }
  | { kind: "completed"; versionId: string }
  | { kind: "failed"; attempts: number };

/**
 * 議題のレポートの状態を決める
 *
 * 議題の分析のバージョンは、失敗したもの以外は1つまで（DB の部分ユニークインデックス）なので、
 * 完了したバージョンがあればそれが唯一のレポートになる。
 *
 * @param completedResponsesCount クローズ時点で完了したインタビューの数。バージョンが1つも無いときだけ使う
 *   （0件ならバージョンは作られない。1件以上でバージョンが無ければ、分析が始まるのを待っている）
 */
export function resolveTopicReportState({
  topicStatus,
  completedResponsesCount,
  versions,
}: {
  topicStatus: string;
  completedResponsesCount: number;
  versions: readonly TopicReportVersionLike[];
}): TopicReportState {
  if (topicStatus !== "closed") {
    return { kind: "not_closed" };
  }

  const completed = versions.find((version) => version.status === "completed");
  if (completed) {
    return { kind: "completed", versionId: completed.id };
  }
  if (versions.some((version) => version.status !== "failed")) {
    return { kind: "in_progress" };
  }
  if (versions.length > 0) {
    return { kind: "failed", attempts: versions.length };
  }
  return completedResponsesCount === 0
    ? { kind: "no_responses" }
    : { kind: "in_progress" };
}
