import { subjectFromTopic } from "@dejimin-gikai/shared/interview-subject";
import { buildSummarySystemPrompt } from "@/features/interview-session/shared/utils/build-summary-system-prompt";
import { buildLoopModeSystemPrompt } from "@/features/interview-session/shared/utils/interview-logic/loop-mode";
import type {
  InterviewConfig,
  InterviewQuestion,
} from "@/features/interview-session/shared/utils/interview-logic/types";
import {
  DEFAULT_INTERVIEW_CHAT_MODEL,
  INTERVIEW_SUMMARY_MODEL,
  TOPIC_ANALYSIS_MODEL,
} from "@/lib/ai/models";

/** 議題のAIインタビューの情報開示ページ（/plaza/[topicId]/interview/disclosure）に出す中身 */
export type PlazaTopicDisclosure = {
  /** 対話（chat フェーズ）のモデル。設定の chat_model、無ければ既定 */
  chatModel: string;
  /** 回答者1人ごとの要約（summary フェーズ）のモデル */
  summaryModel: string;
  /** 受付終了後の集約レポート（論点分析）のモデル */
  analysisModel: string;
  /** インタビュー用のシステムプロンプト（インタビューを始めた時点のもの） */
  systemPrompt: string;
  /** 要約・個別レポート生成用のシステムプロンプト（会話ログを除く） */
  summaryPrompt: string;
};

/**
 * 議題のインタビューで AI に与えている指示（プロンプト）とモデルを、開示用に組み立てる
 *
 * 実際のインタビューと同じ関数・同じ材料で組み立てる（handle-interview-chat-request と同じ）。
 * - 対象は subjectFromTopic（議題の問いと本文。作成者の名前・会派は含まない。D3 §2-2）
 * - モードは loop に固定（D3 §4-1。設定が bulk でも loop の文面を使う。resolveInterviewMode と同じ）
 * - 対話のモデルは設定の chat_model、無ければ既定。要約は固定のモデル
 * - インタビューを始めた時点の形にする（聞いた質問なし。残りの目安時間は設定の estimated_duration。
 *   実際のチャットは開始直後に estimated_duration 分を残り時間として渡すので、時間の進行の指示も含めてそろえる）
 */
export function buildPlazaTopicDisclosure({
  topic,
  config,
  questions,
}: {
  topic: { id: string; title: string; bodyMd: string };
  config: NonNullable<InterviewConfig> & {
    chat_model?: string | null;
    estimated_duration?: number | null;
  };
  questions: InterviewQuestion[];
}): PlazaTopicDisclosure {
  const subject = subjectFromTopic({
    id: topic.id,
    title: topic.title,
    body_md: topic.bodyMd,
  });

  return {
    chatModel: config.chat_model ?? DEFAULT_INTERVIEW_CHAT_MODEL,
    summaryModel: INTERVIEW_SUMMARY_MODEL,
    analysisModel: TOPIC_ANALYSIS_MODEL,
    systemPrompt: buildLoopModeSystemPrompt({
      subject,
      interviewConfig: config,
      questions,
      currentStage: "chat",
      askedQuestionIds: new Set(),
      remainingMinutes: config.estimated_duration ?? null,
    }),
    summaryPrompt: buildSummarySystemPrompt({
      subject,
      interviewConfig: config,
      messages: [],
    }),
  };
}
