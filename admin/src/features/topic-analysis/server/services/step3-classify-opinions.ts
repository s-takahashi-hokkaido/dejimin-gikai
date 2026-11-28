import "server-only";

import { generateObject, type LanguageModel } from "ai";
import { OPENAI_STRUCTURED_OUTPUT_OPTIONS } from "@/lib/ai/models";
import {
  TOPIC_ANALYSIS_BATCH_SIZE,
  TOPIC_ANALYSIS_MAX_CONCURRENCY,
} from "../../shared/constants";
import { opinionClassificationSchema } from "../../shared/schemas";
import type { AnalysisSubject, FlatOpinion } from "../../shared/types";
import { buildClassifyOpinionsPrompt } from "../../shared/utils/build-topic-analysis-prompts";

function chunk<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

type ClassificationResult = {
  interview_report_id: string;
  opinion_index: number;
  topic_names: string[];
};

/**
 * Step 3: 意見をトピックに分類する
 */
export async function classifyOpinions(
  opinions: FlatOpinion[],
  topicNames: string[],
  subject: AnalysisSubject,
  model: LanguageModel
): Promise<ClassificationResult[]> {
  const batches = chunk(opinions, TOPIC_ANALYSIS_BATCH_SIZE);
  const allClassifications: ClassificationResult[] = [];

  for (let i = 0; i < batches.length; i += TOPIC_ANALYSIS_MAX_CONCURRENCY) {
    const concurrent = batches.slice(i, i + TOPIC_ANALYSIS_MAX_CONCURRENCY);
    const results = await Promise.all(
      concurrent.map((batch) =>
        classifyBatch(batch, topicNames, subject, model)
      )
    );
    for (const result of results) {
      allClassifications.push(...result);
    }
  }

  return allClassifications;
}

async function classifyBatch(
  opinions: FlatOpinion[],
  topicNames: string[],
  subject: AnalysisSubject,
  model: LanguageModel
): Promise<ClassificationResult[]> {
  const { object } = await generateObject({
    model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: opinionClassificationSchema,
    prompt: buildClassifyOpinionsPrompt(subject, opinions, topicNames),
  });

  return object.classifications;
}
