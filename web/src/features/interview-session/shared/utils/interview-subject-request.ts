import {
  type InterviewSubjectRef,
  parseSubjectRef,
} from "@dejimin-gikai/shared/interview-subject";

/**
 * `/api/interview/chat` に送る、対象を表すフィールド
 *
 * 対象は `subject` で送る（D2 §6-4）。議案のときは、P4 より前と同じ `billId` も付ける
 * （送る内容を変えないため。サーバーは `subject` を優先する）。
 */
export function subjectRequestFields(subject: InterviewSubjectRef): {
  subject: InterviewSubjectRef;
  billId?: string;
} {
  if (subject.kind === "bill") {
    return { subject, billId: subject.id };
  }
  return { subject };
}

/**
 * `/api/interview/chat` の body から、対象の参照を読む。読めなければ null
 *
 * `subject` があればそれだけを見る。無ければ、P4 より前の画面が送る `billId` を議案として読む
 * （デプロイの切り替わりの間に、開いたままの古い画面から届くため）。
 */
export function resolveRequestSubject(
  body: unknown
): InterviewSubjectRef | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { subject, billId } = body as { subject?: unknown; billId?: unknown };
  if (subject !== undefined) {
    return parseSubjectRef(subject);
  }
  return parseSubjectRef({ kind: "bill", id: billId });
}

/**
 * AI の利用量の記録（`chat_usage_events.metadata`）とログに入れる、対象のフィールド
 *
 * 議案は P4 より前と同じ `billId`。議題は `interviewTopicId`。
 */
export function subjectUsageMetadata(
  subject: InterviewSubjectRef
): { billId: string } | { interviewTopicId: string } {
  if (subject.kind === "bill") {
    return { billId: subject.id };
  }
  return { interviewTopicId: subject.id };
}
