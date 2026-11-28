import "server-only";

import { generateObject, type LanguageModel } from "ai";
import { OPENAI_STRUCTURED_OUTPUT_OPTIONS } from "@/lib/ai/models";
import { TOPIC_ANALYSIS_MAX_CONCURRENCY } from "../../shared/constants";
import { topicReportSchema } from "../../shared/schemas";
import type {
  AnalysisSubject,
  FlatOpinion,
  RepresentativeOpinion,
} from "../../shared/types";
import { buildTopicReportPrompt } from "../../shared/utils/build-topic-analysis-prompts";
import { validateAndReplaceReferences } from "../utils/validate-references";

type TopicReportInput = {
  topicName: string;
  opinions: FlatOpinion[];
};

type TopicReportOutput = {
  name: string;
  description_md: string;
  representative_opinions: RepresentativeOpinion[];
};

/**
 * Step 4: 各トピックの説明文と代表意見を生成する
 *
 * トピックごとに説明文をmarkdown形式で生成し、
 * [ref:N]マーカーのグラウンディング検証を行う
 */
export async function generateTopicReports(
  topics: TopicReportInput[],
  subject: AnalysisSubject,
  validSessionIds: Set<string>,
  model: LanguageModel
): Promise<TopicReportOutput[]> {
  const results = await runWithConcurrency(
    topics,
    TOPIC_ANALYSIS_MAX_CONCURRENCY,
    (topic) => generateSingleTopicReport(topic, subject, validSessionIds, model)
  );

  return results;
}

async function generateSingleTopicReport(
  input: TopicReportInput,
  subject: AnalysisSubject,
  validSessionIds: Set<string>,
  model: LanguageModel
): Promise<TopicReportOutput> {
  const result = await generateObject({
    model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: topicReportSchema,
    prompt: buildTopicReportPrompt(subject, input.topicName, input.opinions),
  });

  const report = result.object;

  // グラウンディング検証: 無効な参照を除去し、[ref:N]を置換
  const { cleanedMd, validReferences } = validateAndReplaceReferences(
    report.description,
    report.references,
    validSessionIds,
    subject.ref
  );

  // representative_opinions から無効な session_id を除去
  const validRepresentatives = report.representative_opinions.filter((op) =>
    validSessionIds.has(op.session_id)
  );

  // ソースメッセージ内容と ref_id をenrich
  const enrichedRepresentatives = validRepresentatives.map((rep) => {
    const source = input.opinions.find(
      (o) => o.session_id === rep.session_id && o.title === rep.opinion_title
    );
    const ref = validReferences.find((r) => r.session_id === rep.session_id);
    return {
      ...rep,
      source_message_content: source?.source_message_content ?? null,
      ref_id: ref?.ref_id ?? null,
    };
  });

  return {
    name: input.topicName,
    description_md: cleanedMd,
    representative_opinions: enrichedRepresentatives,
  };
}

async function runWithConcurrency<T, R>(
  items: T[],
  maxConcurrency: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await fn(items[index], index);
    }
  }

  const workers = Array.from(
    { length: Math.min(maxConcurrency, items.length) },
    () => worker()
  );
  await Promise.all(workers);

  return results;
}
