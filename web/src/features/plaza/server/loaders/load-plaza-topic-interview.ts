import "server-only";

import { parseSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import type { InterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { findInterviewConfigByTopicId } from "@/features/interview-config/server/repositories/interview-config-repository";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import { toPlazaTopicDetail } from "../../shared/utils/build-plaza-topic-detail";
import { plazaTopicInterviewAccess } from "../../shared/utils/plaza-topic-interview-access";
import { findPublishedPlazaTopicById } from "../repositories/plaza-topic-repository";

/** 議題のインタビューの画面（説明ページ・チャット）に渡す議題と設定 */
export type PlazaTopicInterview = {
  topic: PlazaTopicDetail;
  config: NonNullable<InterviewConfig>;
  /** いま回答を受け付けているか。クローズ済みなら、画面は「受付を終了しました」を出す */
  access: "accepting" | "closed";
};

/**
 * 議題のインタビューの画面（/plaza/[topicId]/interview・/interview/chat）のために、議題と設定を読む
 *
 * 下書き・取り下げ済み・無い議題・設定が無い議題は null（404 にする）。URL の ID が UUID の形でなければ DB に聞かない。
 * 受付の可否を決めるので、キャッシュした議題（getPlazaTopicDetail。最大10分古い）は使わず、DB から直接読む（P6 の申し送り）。
 */
export async function loadPlazaTopicInterview(
  topicId: string
): Promise<PlazaTopicInterview | null> {
  const ref = parseSubjectRef({ kind: "topic", id: topicId });
  if (!ref) return null;

  const row = await findPublishedPlazaTopicById(ref.id);
  const access = plazaTopicInterviewAccess(row);
  if (!row || access === "unavailable") return null;

  const topic = toPlazaTopicDetail(row);
  if (!topic) return null;

  const config = await findInterviewConfigByTopicId(ref.id);
  if (!config) return null;

  return { topic, config, access };
}
