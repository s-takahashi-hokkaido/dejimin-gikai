import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

/**
 * 議題（AIインタビュー広場）の個別レポートから、賛否（stance）を外す（D3 §5-1）
 *
 * 議題の要約は、賛否を null しか取れないスキーマで出力させる。ただし構造化出力は strict ではない
 * （OPENAI_STRUCTURED_OUTPUT_OPTIONS）ので、モデルが賛否を書いてくることはありうる。
 * 保存するとき（と、チャットの画面でレポートを見せるとき）にここで外し、議題に賛否が残らないようにする。
 * 議案のレポートはそのまま返す。
 */
export function reportStanceForSubject<T extends { stance?: string | null }>(
  report: T,
  subjectKind: InterviewSubjectKind
): T {
  if (subjectKind !== "topic" || report.stance == null) {
    return report;
  }
  return { ...report, stance: null };
}
