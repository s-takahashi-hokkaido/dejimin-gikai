import "server-only";

import { generateObject, type LanguageModel } from "ai";
import { OPENAI_STRUCTURED_OUTPUT_OPTIONS } from "@/lib/ai/models";
import { topicMergeSchema } from "../../shared/schemas";
import type { AnalysisSubject } from "../../shared/types";
import { buildMergeTopicsPrompt } from "../../shared/utils/build-topic-analysis-prompts";

/**
 * Step 2: 類似トピックをマージする
 *
 * Step 1 で抽出された重複・類似トピックを統合し、
 * 最終的なトピック名一覧を返す
 */
export async function mergeTopics(
  rawTopics: string[],
  subject: AnalysisSubject,
  model: LanguageModel
): Promise<string[]> {
  const { object } = await generateObject({
    model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: topicMergeSchema,
    prompt: buildMergeTopicsPrompt(subject, rawTopics),
  });

  return object.merged_topics.map((t) => t.name);
}
