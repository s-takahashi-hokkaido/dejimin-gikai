import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import type { LanguageModel } from "ai";
import { getChatSupabaseUser } from "@/features/chat/server/utils/supabase-server";
import { assertConfigAcceptsResponses } from "@/features/interview-session/server/services/assert-interview-accepts-responses";
import { generateInitialQuestion } from "@/features/interview-session/server/services/generate-initial-question";
import type { InterviewMessage, InterviewSession } from "../../shared/types";
import type { PlazaFlagOptions } from "../../shared/utils/interview-accepts-responses";
import {
  createInterviewSessionRecord,
  findActiveInterviewSession,
  findInterviewMessagesBySessionId,
} from "../repositories/interview-session-repository";
import type { GetUserFn } from "../utils/verify-session-ownership";

type InitializeInterviewChatDeps = {
  getUser?: GetUserFn;
  model?: LanguageModel;
} & PlazaFlagOptions;

type InitializeInterviewChatResult = {
  session: InterviewSession;
  messages: InterviewMessage[];
};

/**
 * インタビューチャットの初期化処理
 * セッション取得/作成、メッセージ履歴取得、最初の質問生成を行う
 */
export async function initializeInterviewChat(
  subject: InterviewSubjectRef,
  interviewConfigId: string,
  deps?: InitializeInterviewChatDeps
): Promise<InitializeInterviewChatResult> {
  // 認証
  const getUser = deps?.getUser ?? getChatSupabaseUser;
  const {
    data: { user },
    error: getUserError,
  } = await getUser();

  if (getUserError || !user) {
    throw new Error(
      `Failed to get user: ${getUserError?.message || "User not found"}`
    );
  }

  // 議題はオープン中だけ回答を受け付ける（P7）。途中のセッションの再開も、クローズ後はさせない
  await assertConfigAcceptsResponses(interviewConfigId, deps);

  // セッション取得または作成
  let session = await findActiveInterviewSession(interviewConfigId, user.id);
  if (!session) {
    session = await createInterviewSessionRecord({
      interviewConfigId,
      userId: user.id,
    });
  }

  // メッセージ履歴を取得
  let messages = await findInterviewMessagesBySessionId(session.id);

  // メッセージ履歴が空の場合、最初の質問を生成
  if (messages.length === 0) {
    const initialQuestion = await generateInitialQuestion({
      userId: user.id,
      sessionId: session.id,
      subject,
      interviewConfigId,
      deps: { model: deps?.model, plazaEnabled: deps?.plazaEnabled },
    });

    if (initialQuestion) {
      messages = [initialQuestion];
    }
  }

  return {
    session,
    messages,
  };
}
