import type { InterviewSubjectRef } from "@/features/interview-config/shared/utils/interview-subject-ref";
import { isUuid } from "@/lib/utils/is-uuid";
import type { InterviewSessionDetail } from "../../shared/types";
import { isSessionOfConfig } from "../../shared/utils/is-session-of-config";
import {
  findInterviewConfigIdBySubject,
  findInterviewMessagesBySessionId,
  findInterviewReportBySessionId,
  findInterviewSessionById,
} from "../repositories/interview-report-repository";

type GetInterviewSessionDetailOptions = {
  /** 指定すると、この設定のセッションでなければ null を返す（レポートと会話ログは読まない） */
  configId?: string;
};

export async function getInterviewSessionDetail(
  sessionId: string,
  { configId }: GetInterviewSessionDetailOptions = {}
): Promise<InterviewSessionDetail | null> {
  // セッション情報を取得
  let session: Awaited<ReturnType<typeof findInterviewSessionById>>;
  try {
    session = await findInterviewSessionById(sessionId);
  } catch (error) {
    console.error("Failed to fetch interview session:", error);
    return null;
  }

  if (configId !== undefined && !isSessionOfConfig(session, configId)) {
    return null;
  }

  // レポートを取得
  let report: Awaited<ReturnType<typeof findInterviewReportBySessionId>> = null;
  try {
    report = await findInterviewReportBySessionId(sessionId);
  } catch (error) {
    console.error("Failed to fetch interview report:", error);
  }

  // メッセージを取得
  let messages: Awaited<ReturnType<typeof findInterviewMessagesBySessionId>> =
    [];
  try {
    messages = await findInterviewMessagesBySessionId(sessionId);
  } catch (error) {
    console.error("Failed to fetch interview messages:", error);
  }

  return {
    ...session,
    interview_report: report || null,
    interview_messages: messages || [],
  };
}

/**
 * 対象（議案か議題）の回答を1件読む。その対象のセッションでなければ null
 *
 * 認可はしない。議題の回答は、呼び出し側（plaza-topics の loader）で読んでよいかを確かめてから呼ぶ。
 */
export async function getInterviewSessionDetailOfSubject(
  subject: InterviewSubjectRef,
  sessionId: string
): Promise<InterviewSessionDetail | null> {
  if (!isUuid(sessionId)) {
    return null;
  }
  const config = await findInterviewConfigIdBySubject(subject);
  if (!config) {
    return null;
  }
  return getInterviewSessionDetail(sessionId, { configId: config.id });
}
