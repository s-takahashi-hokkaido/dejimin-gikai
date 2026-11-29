import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

/**
 * 個別レポート（回答者1人ごと）と会話ログを、その人に見せてよいか
 *
 * - 本人（セッションの所有者）には見せる
 * - 本人以外には、議案のレポートで本人が公開を許可したものだけを見せる
 * - 議題（AIインタビュー広場）のレポートは、本人以外にはまだ見せない。
 *   公開はクローズ後に限る（K6）ので、クローズを確かめて出す経路は P10 で作る
 *
 * @param onlyOwner 本人だけに見せる画面（完了画面など）なら true
 */
export function canViewInterviewReport({
  subjectKind,
  isPublicByUser,
  isOwner,
  onlyOwner = false,
}: {
  subjectKind: InterviewSubjectKind;
  isPublicByUser: boolean;
  isOwner: boolean;
  onlyOwner?: boolean;
}): boolean {
  if (isOwner) return true;
  if (onlyOwner) return false;
  return subjectKind === "bill" && isPublicByUser;
}
