import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

/**
 * 議題（AIインタビュー広場）の個別レポート（回答者1人ごと）を、本人以外に公開しているか（K6）
 *
 * 公開するのは、議題がクローズした後で、本人が公開を許可し（is_public_by_user）、運営者も公開している（is_public_by_admin）もの。
 * 議案の公開ページと同じく、運営者の公開も要る（運営者だけが切り替えられる。議題の作成者は切り替えられない）。
 * オープン中は、同意済みでも出さない（途中経過を見せない。設計思想 2-5）。
 *
 * @param topicClosed 議題がクローズ済みで、来訪者に見せる議題か（取り下げていない・広場の機能フラグがオン）
 */
export function isTopicReportPublished({
  topicClosed,
  isPublicByUser,
  isPublicByAdmin,
}: {
  topicClosed: boolean;
  isPublicByUser: boolean;
  isPublicByAdmin: boolean;
}): boolean {
  return topicClosed && isPublicByUser && isPublicByAdmin;
}

/**
 * 個別レポート（回答者1人ごと）と会話ログを、その人に見せてよいか
 *
 * - 本人（セッションの所有者）には見せる
 * - 本人以外には、議案のレポートは本人が公開を許可したものを見せる（これまでどおり）
 * - 議題（AIインタビュー広場）のレポートは、クローズ後に公開したもの（isTopicReportPublished）だけを見せる
 *
 * @param onlyOwner 本人だけに見せる画面（完了画面など）なら true
 * @param topicClosed 議題がクローズ済みで、来訪者に見せる議題か（議案では使わない）
 */
export function canViewInterviewReport({
  subjectKind,
  isPublicByUser,
  isPublicByAdmin = false,
  isOwner,
  onlyOwner = false,
  topicClosed = false,
}: {
  subjectKind: InterviewSubjectKind;
  isPublicByUser: boolean;
  isPublicByAdmin?: boolean;
  isOwner: boolean;
  onlyOwner?: boolean;
  topicClosed?: boolean;
}): boolean {
  if (isOwner) return true;
  if (onlyOwner) return false;
  if (subjectKind === "bill") return isPublicByUser;
  return isTopicReportPublished({
    topicClosed,
    isPublicByUser,
    isPublicByAdmin,
  });
}
