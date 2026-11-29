import "server-only";

import { subjectRefFromConfig } from "@dejimin-gikai/shared/interview-subject";
import { cache } from "react";
import {
  getAuthenticatedUser,
  isSessionOwner,
  type LoaderDeps,
} from "@/features/interview-session/server/utils/verify-session-ownership";
import type { InterviewMessage } from "@/features/interview-session/shared/types";
import type { InterviewReport } from "../../shared/types";
import { canViewInterviewReport } from "../../shared/utils/report-access";
import {
  findBillWithContentById,
  findMessagesBySessionId,
  findReportWithSessionById,
} from "../repositories/interview-report-repository";
import {
  billSubjectView,
  getReportSubjectView,
  type ReportSubjectView,
  type ReportSubjectViewOptions,
} from "./get-report-subject-view";

export type ReportWithMessages = {
  report: InterviewReport & {
    session_started_at: string;
    session_completed_at: string | null;
  };
  messages: InterviewMessage[];
  /** インタビューの対象（議案・議題）の見出し */
  subject: ReportSubjectView;
};

/**
 * Fetch report with all messages for the chat log page.
 * Authorization: Accessible if the report is public OR the user is the session owner.
 *
 * 議題（AIインタビュー広場）のレポートは、本人のほかは、クローズ後に本人と運営者が公開したものだけを読める（K6。canViewInterviewReport）。
 * オープン中は、同意済みでも本人以外には出さない。
 *
 * @param options 広場の機能フラグと、ログイン中の利用者の読み方（結合テストで差し替える）
 */
export async function getReportWithMessages(
  reportId: string,
  { getUser, ...options }: ReportSubjectViewOptions & LoaderDeps = {}
): Promise<ReportWithMessages | null> {
  const authResult = await getAuthenticatedUser({ getUser });
  const userId = authResult.authenticated ? authResult.userId : null;

  let report: Awaited<ReturnType<typeof findReportWithSessionById>>;
  try {
    report = await findReportWithSessionById(reportId);
  } catch (error) {
    console.error("Failed to fetch interview report:", error);
    return null;
  }

  const session = report.interview_sessions as {
    user_id: string;
    started_at: string;
    completed_at: string | null;
    interview_configs: {
      bill_id: string | null;
      interview_topic_id: string | null;
    } | null;
  } | null;

  if (!session || !session.interview_configs) {
    console.error("Session or config not found for report");
    return null;
  }
  const subjectRef = subjectRefFromConfig(session.interview_configs);

  // Fetch subject info（議題は、来訪者に見せる議題か・クローズ済みかを認可に使うので先に読む）
  let subject: ReportSubjectView | null;
  try {
    subject =
      subjectRef.kind === "bill"
        ? billSubjectView(await findBillWithContentById(subjectRef.id))
        : await getReportSubjectView(subjectRef, options);
  } catch (error) {
    console.error("Failed to fetch interview subject:", error);
    return null;
  }
  if (!subject) {
    return null;
  }

  // Authorization check: public OR owner（議題はクローズ後に公開したものだけ。canViewInterviewReport）
  const isAllowed = canViewInterviewReport({
    subjectKind: subjectRef.kind,
    isPublicByUser: report.is_public_by_user,
    isPublicByAdmin: report.is_public_by_admin,
    isOwner: userId ? isSessionOwner(session.user_id, userId) : false,
    topicClosed: subject.topicStatus === "closed",
  });

  if (!isAllowed) {
    console.error("Unauthorized access to interview report chat log");
    return null;
  }

  // Fetch messages
  let messages: InterviewMessage[];
  try {
    messages = await findMessagesBySessionId(report.interview_session_id);
  } catch (error) {
    console.error("Failed to fetch interview messages:", error);
    return null;
  }

  const { interview_sessions: _, ...reportData } = report;

  return {
    report: {
      ...reportData,
      session_started_at: session.started_at,
      session_completed_at: session.completed_at,
    },
    messages: messages || [],
    subject,
  };
}

/**
 * 会話ログのページ用（メタデータとページで2回呼ぶため、React cache() でリクエスト内の DB 呼び出しをまとめる）
 */
export const getReportWithMessagesForPage = cache(
  (reportId: string): Promise<ReportWithMessages | null> =>
    getReportWithMessages(reportId)
);
