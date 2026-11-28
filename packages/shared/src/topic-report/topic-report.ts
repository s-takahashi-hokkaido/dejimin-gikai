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
