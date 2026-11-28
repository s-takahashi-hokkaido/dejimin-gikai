import "server-only";
import {
  findInterviewConfigByTopicId,
  hasInterviewSessionsByConfigId,
} from "@/features/interview-config/server/repositories/interview-config-repository";
import type { TopicResponseState } from "../../shared/utils/topic-permissions";

/**
 * 議題の回答が始まっているか（その議題の設定にインタビューセッションが1件でもあるか。機能設計 §3）
 *
 * 設定がまだ無ければ、回答は始まっていない。
 */
export async function loadTopicResponseState(
  topicId: string
): Promise<TopicResponseState> {
  const config = await findInterviewConfigByTopicId(topicId);
  if (!config) {
    return { hasResponses: false };
  }
  return { hasResponses: await hasInterviewSessionsByConfigId(config.id) };
}
