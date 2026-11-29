import "server-only";

import {
  type InterviewSubjectRef,
  subjectRefFromConfig,
} from "@dejimin-gikai/shared/interview-subject";
import {
  getAuthenticatedUser,
  isSessionOwner,
} from "@/features/interview-session/server/utils/verify-session-ownership";
import type { InterviewReport } from "../../shared/types";
import { canViewInterviewReport } from "../../shared/utils/report-access";
import { findReportWithSessionById } from "../repositories/interview-report-repository";

export type InterviewReportWithSessionInfo = InterviewReport & {
  /** インタビューの対象（議案か、AIインタビュー広場の議題か） */
  subject: InterviewSubjectRef;
  /** 議案の ID。議題のレポートでは null */
  bill_id: string | null;
  session_started_at: string;
  session_completed_at: string | null;
};

/**
 * レポートIDからインタビューレポートと関連情報を取得
 * 認可チェック: セッションの所有者のみがレポートを取得できる
 */
export async function getInterviewReportById(
  reportId: string,
  options?: { onlyOwner?: boolean }
): Promise<InterviewReportWithSessionInfo | null> {
  const authResult = await getAuthenticatedUser();

  if (!authResult.authenticated) {
    console.error("Failed to get user:", authResult.error);
    return null;
  }

  const { userId } = authResult;

  let report: Awaited<ReturnType<typeof findReportWithSessionById>>;
  try {
    report = await findReportWithSessionById(reportId);
  } catch (error) {
    console.error("Failed to fetch interview report:", error);
    return null;
  }

  // セッション情報を取得
  const session = report.interview_sessions as {
    user_id: string;
    started_at: string;
    completed_at: string | null;
    interview_configs: {
      bill_id: string | null;
      interview_topic_id: string | null;
    } | null;
  } | null;

  if (!session) {
    console.error("Session not found for report");
    return null;
  }

  // interview_configsから対象（議案・議題）を取得
  if (!session.interview_configs) {
    console.error("Interview config not found for session");
    return null;
  }
  const subject = subjectRefFromConfig(session.interview_configs);

  // 認可チェック: 公開設定されているか、またはセッションの所有者であるか（議題は本人だけ。canViewInterviewReport）
  const isAllowed = canViewInterviewReport({
    subjectKind: subject.kind,
    isPublicByUser: report.is_public_by_user,
    isOwner: isSessionOwner(session.user_id, userId),
    onlyOwner: options?.onlyOwner,
  });

  if (!isAllowed) {
    console.error("Unauthorized access to interview report");
    return null;
  }

  // レポートデータを返す
  const { interview_sessions: _, ...reportData } = report;
  return {
    ...reportData,
    subject,
    bill_id: session.interview_configs.bill_id,
    session_started_at: session.started_at,
    session_completed_at: session.completed_at,
  };
}
