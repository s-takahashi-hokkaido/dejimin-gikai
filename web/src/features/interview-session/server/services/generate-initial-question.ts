import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { openai } from "@ai-sdk/openai";
import { generateText, type LanguageModel, Output } from "ai";
import { recordChatUsage } from "@/features/chat/server/services/cost-tracker";
import { getInterviewConfigForSubject } from "@/features/interview-config/server/loaders/get-interview-config-for-subject";
import { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import {
  DEFAULT_INTERVIEW_CHAT_MODEL,
  OPENAI_STRUCTURED_OUTPUT_OPTIONS,
} from "@/lib/ai/models";
import { interviewChatTextSchema } from "../../shared/schemas";
import type { InterviewMessage } from "../../shared/types";
import { buildInitialQuestionPrompt } from "../../shared/utils/build-initial-question-prompt";
import type { PlazaFlagOptions } from "../../shared/utils/interview-accepts-responses";
import { subjectUsageMetadata } from "../../shared/utils/interview-subject-request";
import { overrideInitialTopicTitle } from "../../shared/utils/override-initial-topic-title";
import { getInterviewSubjectWithHeading } from "../loaders/get-interview-subject";
import { createInterviewMessage } from "../repositories/interview-session-repository";
import { buildInterviewSystemPrompt } from "../utils/build-interview-system-prompt";
import { assertWithinCostLimit } from "./handle-interview-chat-request";

type GenerateInitialQuestionParams = {
  userId: string;
  sessionId: string;
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
  interviewConfigId: string;
  deps?: GenerateQuestionDeps;
};

/** テスト時にモック注入するための外部依存 */
export type GenerateQuestionDeps = {
  model?: LanguageModel;
} & PlazaFlagOptions;

/**
 * インタビューの最初の質問を生成して保存
 *
 * 利用上限に達している場合は生成せず null を返す（画面は固定の開始文を表示する）。
 */
export async function generateInitialQuestion({
  userId,
  sessionId,
  subject,
  interviewConfigId,
  deps,
}: GenerateInitialQuestionParams): Promise<InterviewMessage | null> {
  try {
    // 利用者の回答と同じ上限を掛ける。上限到達時は ChatError になり、下の catch で null を返す
    await assertWithinCostLimit(userId);

    // インタビュー設定と対象の情報を取得
    // どちらもサーバーサイドでの生成処理のため、常にAdmin用（非公開制限なし）を使用する
    const [interviewConfig, subjectWithHeading, questions] = await Promise.all([
      getInterviewConfigForSubject(subject, deps),
      getInterviewSubjectWithHeading(subject, deps),
      getInterviewQuestions(interviewConfigId),
    ]);

    if (!interviewConfig) {
      throw new Error("Interview config not found");
    }
    // 議題はオープン中だけ。設定と中身を別々に読むので、中身の側でクローズが見えたときも作らない
    if (subject.kind === "topic" && !subjectWithHeading) {
      throw new Error("Interview topic is not accepting responses");
    }

    // プロンプトを構築（初期質問なので currentStage は chat、askedQuestionIds は空）
    const systemPrompt = buildInterviewSystemPrompt({
      subject: subjectWithHeading?.subject ?? null,
      interviewConfig,
      questions,
      currentStage: "chat",
      askedQuestionIds: new Set(),
    });

    // インタビュー開始の指示を追加（最初の質問にはクイックリプライとquestion_idを含める）
    const enhancedSystemPrompt = buildInitialQuestionPrompt({
      systemPrompt,
      heading: subjectWithHeading?.heading ?? null,
      firstQuestionId: questions[0]?.id,
      subjectKind: subject.kind,
    });

    // メッセージ履歴なしで最初の質問を生成（構造化出力）
    const modelId = interviewConfig.chat_model ?? DEFAULT_INTERVIEW_CHAT_MODEL;
    const model = deps?.model ?? openai(modelId);
    const result = await generateText({
      model,
      prompt: enhancedSystemPrompt,
      output: Output.object({ schema: interviewChatTextSchema }),
      providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    });

    // 利用コストを記録する。ここで失敗しても質問の表示は妨げない
    try {
      await recordChatUsage({
        userId,
        sessionId,
        promptName: "interview-initial-question",
        model: modelId,
        usage: result.usage,
        metadata: {
          feature: "interview",
          ...subjectUsageMetadata(subject),
          stage: "chat",
        },
      });
    } catch (err) {
      console.error("Failed to record interview usage:", err);
    }

    const generatedText = result.text;

    if (!generatedText?.trim()) {
      console.error("Generated question is empty");
      return null;
    }

    // 初回メッセージのtopic_titleを「はじめに」に強制上書き
    const content = overrideInitialTopicTitle(generatedText);

    // 生成した質問を保存
    return await createInterviewMessage({
      sessionId,
      role: "assistant",
      content,
    });
  } catch (error) {
    console.error("Failed to generate initial question:", error);
    return null;
  }
}
