import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";

/**
 * 議案の行とコンテンツから、インタビューの対象の中身を作る（D2 §4-2）
 *
 * 値の取り方は、置き換える前の fetchBillWithContents と同じにする
 * （論点分析の議案のプロンプトを1文字も変えないため）。
 * - title: ふつう（normal）のコンテンツのタイトル。無ければ議案名
 * - summary / bodyMd: ふつうのコンテンツの要約・本文。無ければ空文字
 */
export function subjectFromBill(
  bill: { id: string; name: string },
  contents: Array<{
    difficulty_level: string;
    title: string;
    summary: string;
    content: string;
  }>
): InterviewSubject {
  const normalContent = contents.find((c) => c.difficulty_level === "normal");

  return {
    ref: { kind: "bill", id: bill.id },
    title: normalContent?.title ?? bill.name,
    name: bill.name,
    summary: normalContent?.summary ?? "",
    bodyMd: normalContent?.content ?? "",
  };
}
