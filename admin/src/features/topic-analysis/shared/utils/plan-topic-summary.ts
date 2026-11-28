import type { TopicOverallSummaryResult } from "../schemas";

/**
 * 回答が少ないときの、議題の全体サマリの作り方（D3 §7）
 *
 * - 意見が0件、または意見がどの論点にも分類されなかった: LLM を呼ばず、3欄とも定型の文にする
 * - 論点に整理できた意見を寄せた回答が1件だけ: 全体像だけを LLM に書かせ、一致・相違は定型の文にする
 *   （完了したインタビューが複数あっても、意見があるのが1件だけなら、立場の違いは読めないため）
 * - それ以外: 3欄とも LLM に書かせる
 *
 * 定型の文でも2節は必ず置く（機能設計 §2 の決定 10「レポートに2節が必ずある」）。
 */

/** 意見が無い・分類された論点が無いときの、全体像の定型文（D3 §7） */
export const TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW =
  "回答はありましたが、論点として整理できる意見はありませんでした。";

/** 意見が無い・分類された論点が無いときの、2節の定型文 */
export const TOPIC_SUMMARY_NO_OPINIONS_SECTION =
  "論点として整理できる意見が無いため、分析できません。";

/**
 * 論点に整理できた回答が1件のときの、2節の定型文（D3 §7 の「回答が1件のため、…」を、
 * 完了したインタビューが複数あっても意見があるのが1件だけのときにも合うようにした）
 */
export const TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION =
  "論点として整理できた回答が1件のため、立場による違いは分析できません。";

export type TopicSummaryPlan =
  /** 3欄とも LLM に書かせる */
  | { kind: "full" }
  /** 全体像だけを LLM に書かせ、2節は定型の文にする */
  | {
      kind: "overview_only";
      agreements: string;
      disagreements: string;
    }
  /** LLM を呼ばない */
  | { kind: "fixed"; summary: TopicOverallSummaryResult };

export function planTopicSummary({
  opinionsCount,
  activeTopicsCount,
  respondentsCount,
}: {
  /** 意見の数 */
  opinionsCount: number;
  /** 意見が1件以上分類された論点の数 */
  activeTopicsCount: number;
  /** 論点に分類された意見を寄せた回答（インタビュー）の数 */
  respondentsCount: number;
}): TopicSummaryPlan {
  if (opinionsCount === 0 || activeTopicsCount === 0) {
    return {
      kind: "fixed",
      summary: {
        overview: TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW,
        agreements: TOPIC_SUMMARY_NO_OPINIONS_SECTION,
        disagreements: TOPIC_SUMMARY_NO_OPINIONS_SECTION,
      },
    };
  }

  if (respondentsCount <= 1) {
    return {
      kind: "overview_only",
      agreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
      disagreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
    };
  }

  return { kind: "full" };
}
