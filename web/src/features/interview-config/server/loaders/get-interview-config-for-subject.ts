import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { siteConfig } from "@/config/site.config";
import type { PlazaFlagOptions } from "@/features/interview-session/shared/utils/interview-accepts-responses";
import { findPublishedPlazaTopicById } from "@/features/plaza/server/repositories/plaza-topic-repository";
import { plazaTopicInterviewAccess } from "@/features/plaza/shared/utils/plaza-topic-interview-access";
import { findInterviewConfigByTopicId } from "../repositories/interview-config-repository";
import {
  getInterviewConfigAdmin,
  type InterviewConfig,
} from "./get-interview-config-admin";

/**
 * インタビューの対象から、インタビューに使う設定を引く（D2 §6-4）
 *
 * - 議案: これまでどおり `getInterviewConfigAdmin`（公開中の設定を優先し、無ければ最新の設定）
 * - 議題: 広場の機能フラグがオンで、議題がオープン中で取り下げていないときだけ、その議題の設定を返す（P7）。
 *   それ以外は null（フラグがオフの間は、画面だけでなく API からも回答を受け付けない）。
 *   クローズの直後でも古い状態で受け付けないよう、議題も設定もキャッシュせずに DB から読む
 */
export async function getInterviewConfigForSubject(
  subject: InterviewSubjectRef,
  { plazaEnabled = siteConfig.features.plaza }: PlazaFlagOptions = {}
): Promise<InterviewConfig | null> {
  if (subject.kind === "bill") {
    return getInterviewConfigAdmin(subject.id);
  }
  if (!plazaEnabled) {
    return null;
  }
  const topic = await findPublishedPlazaTopicById(subject.id);
  if (plazaTopicInterviewAccess(topic) !== "accepting") {
    return null;
  }
  return findInterviewConfigByTopicId(subject.id);
}
