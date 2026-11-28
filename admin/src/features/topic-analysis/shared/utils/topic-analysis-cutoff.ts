/**
 * 議題の論点分析に含める回答の締め切り（機能設計 §6-1）
 *
 * 分析の対象は「クローズ時点で完了しているインタビュー」だけ（completed_at <= closed_at）。
 * クローズしていない議題は締め切りが無いので null を返す。呼び出し側は分析を始めない
 * （オープン中に分析すると、途中経過が出てしまう。設計思想 2-5）。
 */
export function resolveTopicAnalysisCutoff(topic: {
  status: string;
  closed_at: string | null;
}): string | null {
  if (topic.status !== "closed" || topic.closed_at === null) {
    return null;
  }
  return topic.closed_at;
}

/** クローズしていない議題を分析しようとしたときの理由 */
export const TOPIC_NOT_CLOSED_MESSAGE =
  "クローズしていない議題は論点分析できません";
