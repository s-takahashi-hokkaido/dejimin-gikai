import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";

/**
 * 議案詳細ページへのリンクを取得
 */
export function getBillDetailLink(
  billId: string,
  previewToken?: string
): string {
  if (previewToken) {
    return `/preview/bills/${billId}?token=${previewToken}`;
  }
  return `/bills/${billId}`;
}

/**
 * インタビューLPページへのリンクを取得
 */
export function getInterviewLPLink(
  billId: string,
  previewToken?: string
): string {
  if (previewToken) {
    return `/preview/bills/${billId}/interview?token=${previewToken}`;
  }
  return `/bills/${billId}/interview`;
}

/**
 * インタビュー情報開示ページへのリンクを取得
 */
export function getInterviewDisclosureLink(
  billId: string,
  previewToken?: string
): string {
  if (previewToken) {
    return `/preview/bills/${billId}/interview/disclosure?token=${previewToken}`;
  }
  return `/bills/${billId}/interview/disclosure`;
}

/**
 * インタビューチャットページへのリンクを取得
 */
export function getInterviewChatLink(
  billId: string,
  previewToken?: string
): string {
  if (previewToken) {
    return `/preview/bills/${billId}/interview/chat?token=${previewToken}`;
  }
  return `/bills/${billId}/interview/chat`;
}

/**
 * インタビューの対象（議案・議題）の詳細ページへのリンクを取得
 *
 * 議案は getBillDetailLink と同じ。議題は議題詳細（`/plaza/[topicId]`）。
 * プレビューは議題には広げない（P2b）ので、議題では previewToken を使わない
 */
export function getSubjectDetailLink(
  subject: InterviewSubjectRef,
  previewToken?: string
): string {
  if (subject.kind === "bill") {
    return getBillDetailLink(subject.id, previewToken);
  }
  return `/plaza/${subject.id}`;
}

/**
 * インタビューの対象のインタビューLPページへのリンクを取得
 *
 * 議案は getInterviewLPLink と同じ。議題は `/plaza/[topicId]/interview`
 */
export function getSubjectInterviewLPLink(
  subject: InterviewSubjectRef,
  previewToken?: string
): string {
  if (subject.kind === "bill") {
    return getInterviewLPLink(subject.id, previewToken);
  }
  return `/plaza/${subject.id}/interview`;
}

/**
 * インタビューの対象のインタビューチャットページへのリンクを取得
 *
 * 議案は getInterviewChatLink と同じ。議題は `/plaza/[topicId]/interview/chat`
 */
export function getSubjectInterviewChatLink(
  subject: InterviewSubjectRef,
  previewToken?: string
): string {
  if (subject.kind === "bill") {
    return getInterviewChatLink(subject.id, previewToken);
  }
  return `/plaza/${subject.id}/interview/chat`;
}

/**
 * インタビューの対象のAIインタビュー情報開示ページへのリンクを取得
 *
 * 議案は getInterviewDisclosureLink と同じ。議題は `/plaza/[topicId]/interview/disclosure`
 */
export function getSubjectInterviewDisclosureLink(
  subject: InterviewSubjectRef,
  previewToken?: string
): string {
  if (subject.kind === "bill") {
    return getInterviewDisclosureLink(subject.id, previewToken);
  }
  return `/plaza/${subject.id}/interview/disclosure`;
}

/**
 * インタビュー完了レポートページへのリンクを取得
 */
export function getInterviewReportCompleteLink(reportId: string): string {
  return `/report/${reportId}/complete`;
}

/**
 * 公開レポートページへのリンクを取得
 */
export function getPublicReportLink(reportId: string): string {
  return `/report/${reportId}`;
}

/**
 * インタビュー会話ログページへのリンクを取得
 */
export function getInterviewChatLogLink(reportId: string): string {
  return `/report/${reportId}/chat-log`;
}
