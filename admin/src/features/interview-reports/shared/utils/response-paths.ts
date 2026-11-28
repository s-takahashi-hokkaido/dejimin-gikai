import type { InterviewSubjectRef } from "@/features/interview-config/shared/utils/interview-subject-ref";

/**
 * 回答の閲覧画面のパス
 *
 * 議案と AIインタビュー広場の議題で、一覧と詳細の画面は同じものを使い、パスだけが違う（D2 §6-3）。
 */

/** 回答の一覧。議案: `/bills/{id}/reports` ／ 議題: `/plaza-topics/{id}/responses` */
export function responseListPath(subject: InterviewSubjectRef): string {
  return subject.kind === "bill"
    ? `/bills/${subject.id}/reports`
    : `/plaza-topics/${subject.id}/responses`;
}

/** 回答の一覧の、指定したページ */
export function responseListPagePath(
  subject: InterviewSubjectRef,
  page: number
): string {
  return `${responseListPath(subject)}?page=${page}`;
}

/** 回答1件（インタビューセッション）の詳細 */
export function responseDetailPath(
  subject: InterviewSubjectRef,
  sessionId: string
): string {
  return `${responseListPath(subject)}/${sessionId}`;
}
