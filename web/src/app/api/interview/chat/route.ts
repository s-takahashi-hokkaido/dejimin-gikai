import { getChatSupabaseUser } from "@/features/chat/server/utils/supabase-server";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import {
  DAILY_COST_LIMIT_MESSAGE,
  GENERIC_ERROR_MESSAGE,
  INTERVIEW_NOT_ACCEPTING_MESSAGE,
} from "@/features/chat/shared/utils/user-facing-error-message";
import { handleInterviewChatRequest } from "@/features/interview-session/server/services/handle-interview-chat-request";
import { resolveRequestSubject } from "@/features/interview-session/shared/utils/interview-subject-request";

export async function POST(req: Request) {
  const body = await req.json();
  const {
    messages,
    currentStage,
    isRetry,
  }: {
    messages: Array<{ role: string; content: string }>;
    currentStage: "chat" | "summary" | "summary_complete";
    isRetry?: boolean;
  } = body;
  // 対象は body.subject（{ kind, id }）。無ければ P4 より前の画面が送る billId を議案として読む
  const subject = resolveRequestSubject(body);

  const {
    data: { user },
    error: getUserError,
  } = await getChatSupabaseUser();

  if (getUserError || !user) {
    return new Response(
      JSON.stringify({
        error: "Anonymous session required",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!subject) {
    return new Response(
      JSON.stringify({
        error: "subject is required",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    return await handleInterviewChatRequest({
      messages,
      subject,
      currentStage,
      isRetry,
    });
  } catch (error) {
    console.error("Interview chat request error:", error);

    // 議題の受付が終わっている（画面を開いたままクローズ・取り下げされた場合を含む）
    if (
      error instanceof ChatError &&
      error.code === ChatErrorCode.INTERVIEW_NOT_ACCEPTING
    ) {
      return new Response(INTERVIEW_NOT_ACCEPTING_MESSAGE, {
        status: 409,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    // レートリミットエラー
    if (
      error instanceof ChatError &&
      error.code === ChatErrorCode.DAILY_COST_LIMIT_REACHED
    ) {
      return new Response(DAILY_COST_LIMIT_MESSAGE, {
        status: 429,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    return new Response(
      // 内部のエラー文（英語・OpenAI の応答など）は利用者に見せない。詳細は上のログで追う
      GENERIC_ERROR_MESSAGE,
      {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      }
    );
  }
}
