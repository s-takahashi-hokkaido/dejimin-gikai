import "server-only";
import type { TopicOpenContext } from "../../shared/utils/topic-lifecycle";
import { hasOpenTopicByAuthor } from "../repositories/plaza-topic-repository";
import { loadTopicInterviewConfigSummary } from "./load-topic-interview-config-summary";

/** その人にオープン中の議題があるか */
export async function loadHasOpenTopic(actorId: string): Promise<boolean> {
  return hasOpenTopicByAuthor(actorId);
}

/** オープンの判定（validateTopicOpen）に使う情報を読む */
export async function loadTopicOpenContext(
  actorId: string,
  topicId: string
): Promise<TopicOpenContext> {
  const [hasOpenTopic, interviewConfig] = await Promise.all([
    hasOpenTopicByAuthor(actorId),
    loadTopicInterviewConfigSummary(topicId),
  ]);
  return { hasOpenTopic, interviewConfig };
}
