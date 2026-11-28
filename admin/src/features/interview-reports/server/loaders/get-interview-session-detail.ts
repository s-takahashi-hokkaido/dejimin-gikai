import type { InterviewSubjectRef } from "@/features/interview-config/shared/utils/interview-subject-ref";
import { isUuid } from "@/lib/utils/is-uuid";
import type { InterviewSessionDetail } from "../../shared/types";
import { isConfigOfSubject } from "../../shared/utils/is-config-of-subject";
import {
  findInterviewConfigSubjectById,
  findInterviewMessagesBySessionId,
  findInterviewReportBySessionId,
  findInterviewSessionById,
} from "../repositories/interview-report-repository";

type GetInterviewSessionDetailOptions = {
  /** 指定すると、この対象のセッションでなければ null を返す（レポートと会話ログは読まない） */
  subject?: InterviewSubjectRef;
};

export async function getInterviewSessionDetail(
  sessionId: string,
  { subject }: GetInterviewSessionDetailOptions = {}
): Promise<InterviewSessionDetail | null> {
  // セッション情報を取得
  let session: Awaited<ReturnType<typeof findInterviewSessionById>>;
  try {
    session = await findInterviewSessionById(sessionId);
  } catch (error) {
    console.error("Failed to fetch interview session:", error);
    return null;
  }

  if (subject) {
    const config = await findInterviewConfigSubjectById(
      session.interview_config_id
    );
    if (!config || !isConfigOfSubject(config, subject)) {
      return null;
    }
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
 * URL の対象とセッションの ID の組で開くので、ほかの対象のセッションを開けないようにする
 * （議案の URL から、取り下げた議題の回答を開くことなど）。
 * 議案は設定を複数持てるので、セッションの設定がその議案のものかで確かめる。
 * 議題の回答を読んでよいかの認可はしない。呼び出し側（plaza-topics の loader）で確かめてから呼ぶ。
 */
export async function getInterviewSessionDetailOfSubject(
  subject: InterviewSubjectRef,
  sessionId: string
): Promise<InterviewSessionDetail | null> {
  if (!isUuid(sessionId)) {
    return null;
  }
  return getInterviewSessionDetail(sessionId, { subject });
}
