import "server-only";

import { generateObject, type LanguageModel } from "ai";
import { OPENAI_STRUCTURED_OUTPUT_OPTIONS } from "@/lib/ai/models";
import {
  overallSummarySchema,
  topicOverallSummarySchema,
  topicOverviewOnlySchema,
} from "../../shared/schemas";
import type { AnalysisSubject } from "../../shared/types";
import { composeTopicSummaryMarkdown } from "../../shared/utils/compose-topic-summary-markdown";
import { planTopicSummary } from "../../shared/utils/plan-topic-summary";
import {
  buildBillOverallSummaryPrompt,
  buildTopicOverallSummaryPrompt,
} from "../../shared/utils/build-topic-analysis-prompts";

type TopicSummaryInput = {
  name: string;
  description_md: string;
  opinionsCount: number;
};

interface GenerateOverallSummaryParams {
  topics: TopicSummaryInput[];
  subject: AnalysisSubject;
  totalOpinionsCount: number;
  totalSessionsCount: number;
  /** 論点に分類された意見を寄せた回答（インタビュー）の数。議題で、回答1件の扱いを決めるのに使う */
  respondentsCount: number;
  model: LanguageModel;
}

/**
 * Step 5: 全体サマリを生成する
 *
 * 全トピックのレポートをもとに、分析全体の要約文を生成する。
 * 戻り値は topic_analysis_versions.summary_md に保存する Markdown。
 * - 議案: 従来どおり、1つの文章を書かせる
 * - 議題: 全体像・一致している点・割れている点の3欄を書かせ、1つの Markdown に組み立てる（D3 §6-3）
 */
export async function generateOverallSummary(
  params: GenerateOverallSummaryParams
): Promise<string> {
  if (params.subject.ref.kind === "topic") {
    return generateTopicOverallSummary(params);
  }

  const result = await generateObject({
    model: params.model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: overallSummarySchema,
    prompt: buildBillOverallSummaryPrompt({
      subject: params.subject,
      topics: params.topics,
      opinionsCount: params.totalOpinionsCount,
      sessionsCount: params.totalSessionsCount,
    }),
  });

  return result.object.summary;
}

/**
 * 議題の全体サマリ
 *
 * 3欄はどれも空を許さないスキーマで検証する。欄が欠けた・空だった出力は generateObject が例外にするので、
 * その分析は失敗になる（機能設計 §2 の決定 10。P9 の自動再実行の対象）。
 * 回答が少ないときは、件数に応じて LLM を呼ぶ欄を減らす（D3 §7）。
 */
async function generateTopicOverallSummary({
  topics,
  subject,
  totalOpinionsCount,
  totalSessionsCount,
  respondentsCount,
  model,
}: GenerateOverallSummaryParams): Promise<string> {
  const plan = planTopicSummary({
    opinionsCount: totalOpinionsCount,
    activeTopicsCount: topics.length,
    respondentsCount,
  });

  if (plan.kind === "fixed") {
    return composeTopicSummaryMarkdown(plan.summary);
  }

  const prompt = buildTopicOverallSummaryPrompt({
    subject,
    topics,
    opinionsCount: totalOpinionsCount,
    sessionsCount: totalSessionsCount,
    mode: plan.kind,
  });

  if (plan.kind === "overview_only") {
    const { object } = await generateObject({
      model,
      providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
      schema: topicOverviewOnlySchema,
      prompt,
    });
    return composeTopicSummaryMarkdown({
      overview: object.overview,
      agreements: plan.agreements,
      disagreements: plan.disagreements,
    });
  }

  const { object } = await generateObject({
    model,
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    schema: topicOverallSummarySchema,
    prompt,
  });
  return composeTopicSummaryMarkdown(object);
}
