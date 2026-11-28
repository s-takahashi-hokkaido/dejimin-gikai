import "server-only";

import { generateObject, type LanguageModel } from "ai";
import { OPENAI_STRUCTURED_OUTPUT_OPTIONS } from "@/lib/ai/models";
import {
  TOPIC_ANALYSIS_BATCH_SIZE,
  TOPIC_ANALYSIS_MAX_CONCURRENCY,
} from "../../shared/constants";
import { topicExtractionSchema } from "../../shared/schemas";
import type { AnalysisSubject, FlatOpinion } from "../../shared/types";
import { buildExtractTopicsPrompt } from "../../shared/utils/build-topic-analysis-prompts";

function chunk<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Step 1: 意見リストからトピックを抽出する
 * バッチに分割し、並列でLLM呼び出しを行う
 */
export async function extractTopics(
  opinions: FlatOpinion[],
  subject: AnalysisSubject,
  model: LanguageModel
): Promise<string[]> {
  const batches = chunk(opinions, TOPIC_ANALYSIS_BATCH_SIZE);
  const allTopics: string[] = [];

  // チャンク並列実行（MAX_CONCURRENCY ずつ）
  for (let i = 0; i < batches.length; i += TOPIC_ANALYSIS_MAX_CONCURRENCY) {
    const concurrent = batches.slice(i, i + TOPIC_ANALYSIS_MAX_CONCURRENCY);
    const results = await Promise.all(
      concurrent.map((batch) => extractTopicsFromBatch(batch, subject, model))
    );
    for (const result of results) {
      allTopics.push(...result);
    }
  }

  return allTopics;
}

async function extractTopicsFromBatch(
  opinions: FlatOpinion[],
  subject: AnalysisSubject,
  model: LanguageModel
): Promise<string[]> {
  const { object } = await generateObject({
    model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: topicExtractionSchema,
    prompt: buildExtractTopicsPrompt(subject, opinions),
  });

  return object.topics.map((t) => t.name);
}
