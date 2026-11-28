import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

/**
 * インタビューの対象（議案か、AIインタビュー広場の議題か）
 *
 * 型と純粋関数の正本は packages/shared（D2 §4。P4 で作った）。
 * admin の呼び出し元を変えないよう、ここから再エクスポートする。
 */
export {
  type InterviewSubjectKind,
  type InterviewSubjectRef,
  parseSubjectRef as parseInterviewSubjectRef,
  subjectColumn,
} from "@dejimin-gikai/shared/interview-subject";

/** 画面とプロンプトで対象を呼ぶ語（議案の文言は今のまま「法案」） */
export const SUBJECT_LABELS: Record<InterviewSubjectKind, string> = {
  bill: "法案",
  topic: "議題",
};
