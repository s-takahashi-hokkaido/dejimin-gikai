import "server-only";

import type {
  InterviewSubject,
  InterviewSubjectRef,
} from "@dejimin-gikai/shared/interview-subject";
import { openai } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  type LanguageModel,
  type LanguageModelUsage,
  Output,
  streamText,
} from "ai";
import {
  checkDailyCostGuard,
  recordChatUsage,
} from "@/features/chat/server/services/cost-tracker";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import type { InterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { getInterviewConfigForSubject } from "@/features/interview-config/server/loaders/get-interview-config-for-subject";
import { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import { createInterviewSession } from "@/features/interview-session/server/actions/create-interview-session";
import { getInterviewMessages } from "@/features/interview-session/server/loaders/get-interview-messages";
import { getInterviewSession } from "@/features/interview-session/server/loaders/get-interview-session";
import { getInterviewSubject } from "@/features/interview-session/server/loaders/get-interview-subject";
import {
  interviewChatTextSchema,
  interviewChatWithReportSchemaFor,
} from "@/features/interview-session/shared/schemas";
import type {
  InterviewChatRequestParams,
  InterviewMessage,
  InterviewSession,
} from "@/features/interview-session/shared/types";
import {
  DEFAULT_INTERVIEW_CHAT_MODEL,
  INTERVIEW_SUMMARY_MODEL,
  OPENAI_STRUCTURED_OUTPUT_OPTIONS,
} from "@/lib/ai/models";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { subjectUsageMetadata } from "../../shared/utils/interview-subject-request";
import { mergeMessagesWithIds } from "../../shared/utils/merge-messages-with-ids";
import { resolveInterviewMode } from "../../shared/utils/resolve-interview-mode";
import {
  buildInterviewSystemPrompt,
  buildSummarySystemPrompt,
} from "../utils/build-interview-system-prompt";
import { collectAskedQuestionIds } from "../utils/interview-logic";
import { bulkModeLogic } from "../utils/interview-logic/bulk-mode";
import { loopModeLogic } from "../utils/interview-logic/loop-mode";
import { saveInterviewMessage } from "./save-interview-message";

// モードロジックのマップ
const modeLogicMap = {
  bulk: bulkModeLogic,
  loop: loopModeLogic,
} as const;

/** テスト時にモック注入するための外部依存 */
export type InterviewChatDeps = {
  chatModel?: LanguageModel;
  summaryModel?: LanguageModel;
  /** テスト時に認証をバイパスするためのセッション取得関数 */
  getSession?: (configId: string) => Promise<InterviewSession | null>;
  /** テスト時に認証をバイパスするためのメッセージ取得関数 */
  getMessages?: (sessionId: string) => Promise<InterviewMessage[]>;
  /** テスト時にcookies依存をバイパスするための対象（議案・議題）の取得関数 */
  getSubject?: (
    subject: InterviewSubjectRef
  ) => Promise<InterviewSubject | null>;
  /** テスト時にnext/cache依存をバイパスするためのインタビュー設定取得関数 */
  getInterviewConfig?: (
    subject: InterviewSubjectRef
  ) => Promise<InterviewConfig | null>;
};

/**
 * インタビューチャットリクエストを処理してストリーミングレスポンスを返す
 *
 * チャットLLM自身がnext_stageを出力するため、
 * 別途ファシリテーターLLMを呼び出す必要はない。
 */
export async function handleInterviewChatRequest({
  messages,
  subject,
  currentStage,
  isRetry = false,
  deps,
}: InterviewChatRequestParams & { deps?: InterviewChatDeps }) {
  // インタビュー設定と対象の情報を取得（テスト時はdeps経由でNext.js依存をバイパス）
  const getInterviewConfigFn =
    deps?.getInterviewConfig ?? getInterviewConfigForSubject;
  const getSubjectFn = deps?.getSubject ?? getInterviewSubject;
  const [interviewConfig, interviewSubject] = await Promise.all([
    getInterviewConfigFn(subject),
    getSubjectFn(subject),
  ]);

  // 議題はオープン中だけ受け付ける（画面を開いたままクローズされた場合を含む。P7）。
  // 設定と中身は別々に読むので、どちらかでクローズが見えたら受け付けない
  if (subject.kind === "topic" && (!interviewConfig || !interviewSubject)) {
    throw new ChatError(ChatErrorCode.INTERVIEW_NOT_ACCEPTING);
  }

  if (!interviewConfig) {
    throw new Error("Interview config not found");
  }

  // セッション取得または作成（テスト時はdeps経由で認証をバイパス）
  const getSessionFn = deps?.getSession ?? getInterviewSession;
  const session =
    (await getSessionFn(interviewConfig.id)) ??
    (await createInterviewSession({ interviewConfigId: interviewConfig.id }));

  // コスト上限チェック（超過していればLLMを呼ばずに終了）
  await assertWithinCostLimit(session.user_id);

  // 最新のメッセージを取得
  const lastMessage = messages[messages.length - 1];

  // ユーザーメッセージを保存
  if (lastMessage?.role === "user") {
    const userMessageText = lastMessage.content;

    if (userMessageText.trim()) {
      await saveInterviewMessage({
        sessionId: session.id,
        role: "user",
        content: userMessageText,
        isRetry,
      });
    }
  }

  // 事前定義質問を取得
  const questions = await getInterviewQuestions(interviewConfig.id);

  // モードに応じたロジックを取得（DBの設定を使用。議題は loop に固定。D3 §4-1）
  const mode = resolveInterviewMode(subject.kind, interviewConfig.mode);
  const logic = modeLogicMap[mode] ?? bulkModeLogic;

  // DBから最新を含む全メッセージを取得（テスト時はdeps経由で認証をバイパス）
  const getMessagesFn = deps?.getMessages ?? getInterviewMessages;
  const dbMessages = await getMessagesFn(session.id);

  // 既に聞いた質問IDを収集
  const askedQuestionIds = collectAskedQuestionIds(dbMessages);

  // クライアントから受け取ったステージで判定
  const isSummaryPhase = currentStage === "summary";

  // 次に聞くべき質問を特定（モードに応じてロジックが異なる）
  const effectiveNextQuestionId = logic.calculateNextQuestionId({
    messages: dbMessages,
    questions,
  });

  // 残り目安時間を計算（estimated_durationが設定されている場合のみ）
  const remainingMinutes = interviewConfig.estimated_duration
    ? Math.max(
        0,
        Math.ceil(
          interviewConfig.estimated_duration -
            (Date.now() - new Date(session.started_at).getTime()) / 60000
        )
      )
    : null;

  // summaryフェーズではメッセージにDBのIDをマージ
  const summaryMessages = isSummaryPhase
    ? mergeMessagesWithIds(messages, dbMessages)
    : messages;

  // システムプロンプトを構築（ステージ遷移ガイダンスを含む）
  const systemPrompt = isSummaryPhase
    ? buildSummarySystemPrompt({
        subject: interviewSubject,
        interviewConfig,
        messages: summaryMessages,
      })
    : buildInterviewSystemPrompt({
        subject: interviewSubject,
        interviewConfig,
        questions,
        nextQuestionId: effectiveNextQuestionId,
        currentStage,
        askedQuestionIds,
        remainingMinutes,
      });

  logger.debug("System Prompt:", systemPrompt);

  // ストリーミングレスポンスを生成（LLMがnext_stageを直接出力）
  return generateStreamingResponse({
    systemPrompt,
    messages,
    sessionId: session.id,
    userId: session.user_id,
    subject,
    isSummaryPhase,
    chatModel: deps?.chatModel,
    summaryModel: deps?.summaryModel,
    configChatModel: interviewConfig.chat_model,
    stage: currentStage,
  });
}

/**
 * ストリーミングレスポンスを生成
 *
 * LLMの出力スキーマにnext_stageが含まれるため、
 * 後からストリームに注入する必要はない。
 */
async function generateStreamingResponse({
  systemPrompt,
  messages,
  sessionId,
  userId,
  subject,
  isSummaryPhase,
  chatModel,
  summaryModel,
  configChatModel,
  stage,
}: {
  systemPrompt: string;
  messages: { role: string; content: string }[];
  sessionId: string;
  userId: string;
  subject: InterviewSubjectRef;
  isSummaryPhase: boolean;
  chatModel?: LanguageModel;
  summaryModel?: LanguageModel;
  configChatModel?: string | null;
  stage: string;
}) {
  // summaryフェーズは固定のモデル、chatフェーズは設定のモデルを優先
  // コスト記録に使うためモデルIDは文字列としても保持する
  const modelId = isSummaryPhase
    ? INTERVIEW_SUMMARY_MODEL
    : (configChatModel ?? DEFAULT_INTERVIEW_CHAT_MODEL);
  const model = isSummaryPhase
    ? (summaryModel ?? openai(modelId))
    : (chatModel ?? openai(modelId));

  const functionId = isSummaryPhase ? "interview-summary" : "interview-chat";

  // ストリーミング中のエラーは呼び出し側の try/catch では捕まらないため、ここで入力とあわせて記録する
  const handleError = ({ error }: { error: unknown }) => {
    console.error("LLM generation error:", {
      functionId,
      model: modelId,
      sessionId,
      ...subjectUsageMetadata(subject),
      stage,
      userText: messages.findLast((message) => message.role === "user")
        ?.content,
      error,
    });
    throw new Error(
      `LLM generation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  };

  const handleFinish = async (event: {
    text?: string;
    usage?: LanguageModelUsage;
  }) => {
    try {
      if (event.text) {
        await saveInterviewMessage({
          sessionId,
          role: "assistant",
          content: event.text,
        });
      }
    } catch (err) {
      console.error("Failed to save interview message:", err);
    }

    // 利用コストを記録する。ここで失敗してもユーザーへの応答は妨げない
    try {
      if (event.usage) {
        await recordChatUsage({
          userId,
          sessionId,
          promptName: functionId,
          model: modelId,
          usage: event.usage,
          metadata: {
            feature: "interview",
            ...subjectUsageMetadata(subject),
            stage,
          },
        });
      }
    } catch (err) {
      console.error("Failed to record interview usage:", err);
    }
  };

  const uiMessages = messages.map((message) => ({
    role: message.role as "user" | "assistant",
    parts: [{ type: "text" as const, text: message.content }],
  }));

  const streamParams = {
    model,
    system: systemPrompt,
    messages: await convertToModelMessages(uiMessages),
    providerOptions: OPENAI_STRUCTURED_OUTPUT_OPTIONS,
    onError: handleError,
    onFinish: handleFinish,
  } as const;

  try {
    let textStream: ReadableStream<string>;

    if (isSummaryPhase) {
      // 議題のレポートは賛否を持たない（stance は null しか取れない。D3 §5-1）
      const result = streamText({
        ...streamParams,
        output: Output.object({
          schema: interviewChatWithReportSchemaFor(subject.kind),
        }),
      });
      textStream = result.textStream;
    } else {
      const result = streamText({
        ...streamParams,
        output: Output.object({ schema: interviewChatTextSchema }),
      });
      textStream = result.textStream;
    }

    // LLMがnext_stageを直接出力するため、ストリームをそのまま返す
    return new Response(textStream.pipeThrough(new TextEncoderStream()), {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    handleError({ error });
    throw error;
  }
}

/**
 * 当日のAI利用コストが上限内であることを確認する
 *
 * 上限に達していれば ChatError を投げる。
 * 判定処理自体が失敗した場合は、ログに記録して続行する（チャット側と同じ方針）。
 */
export async function assertWithinCostLimit(userId: string): Promise<void> {
  try {
    const guard = await checkDailyCostGuard({
      userId,
      perUserLimitUsd: env.interview.dailyCostLimitUsd,
    });

    if (!guard.allowed) {
      console.warn(`Interview cost limit reached: reason=${guard.reason}`);
      throw new ChatError(ChatErrorCode.DAILY_COST_LIMIT_REACHED);
    }
  } catch (error) {
    if (error instanceof ChatError) {
      throw error;
    }
    console.error("Cost limit check error:", error);
  }
}
