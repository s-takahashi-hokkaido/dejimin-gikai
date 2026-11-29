import "server-only";

import { subjectRefFromConfig } from "@dejimin-gikai/shared/interview-subject";
import {
  getAuthenticatedUser,
  isSessionOwner,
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
  getReportSubjectView,
  type ReportSubjectView,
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
 * 議題（AIインタビュー広場）のレポートは、本人だけが読める。
 * 公開はクローズ後に限る（K6）ので、本人以外に出す経路は、クローズ後の公開ページと一緒に P10 で作る。
 */
export async function getReportWithMessages(
  reportId: string
): Promise<ReportWithMessages | null> {
  const authResult = await getAuthenticatedUser();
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

  // Authorization check: public OR owner（議題は本人だけ。canViewInterviewReport）
  const isAllowed = canViewInterviewReport({
    subjectKind: subjectRef.kind,
    isPublicByUser: report.is_public_by_user,
    isOwner: userId ? isSessionOwner(session.user_id, userId) : false,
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

  // Fetch subject info
  let subject: ReportSubjectView | null;
  try {
    subject =
      subjectRef.kind === "bill"
        ? billSubjectView(await findBillWithContentById(subjectRef.id))
        : await getReportSubjectView(subjectRef);
  } catch (error) {
    console.error("Failed to fetch interview subject:", error);
    return null;
  }
  if (!subject) {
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
 * 議案の見出し（これまでと同じく、公開状態によらず管理者のクライアントで引いた議案から作る）
 */
function billSubjectView(
  bill: Awaited<ReturnType<typeof findBillWithContentById>>
): ReportSubjectView {
  const content = Array.isArray(bill.bill_contents)
    ? bill.bill_contents[0]
    : bill.bill_contents;
  return {
    ref: { kind: "bill", id: bill.id },
    title: content?.title || bill.name,
    thumbnailUrl: bill.thumbnail_url,
    author: null,
  };
}
