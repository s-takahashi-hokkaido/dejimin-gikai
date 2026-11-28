import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import {
  getInterviewConfigAdmin,
  type InterviewConfig,
} from "./get-interview-config-admin";

/**
 * インタビューの対象から、インタビューに使う設定を引く（D2 §6-4）
 *
 * - 議案: これまでどおり `getInterviewConfigAdmin`（公開中の設定を優先し、無ければ最新の設定）
 * - 議題: まだ引かない（null）。議題の状態（オープン中か）を確かめてから引く処理を P7 で入れる。
 *   それまでは、議題を指定してもインタビューは始まらない
 */
export async function getInterviewConfigForSubject(
  subject: InterviewSubjectRef
): Promise<InterviewConfig | null> {
  if (subject.kind === "bill") {
    return getInterviewConfigAdmin(subject.id);
  }
  return null;
}
