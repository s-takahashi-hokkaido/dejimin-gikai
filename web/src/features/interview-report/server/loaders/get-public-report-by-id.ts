import "server-only";

import {
  isUuid,
  subjectRefFromConfig,
} from "@dejimin-gikai/shared/interview-subject";
import { cache } from "react";
import type { InterviewReport } from "../../shared/types";
import { isTopicReportPublished } from "../../shared/utils/report-access";
import {
  findBillWithContentById,
  findMessagesBySessionId,
  findPublicReportWithSessionById,
} from "../repositories/interview-report-repository";
import {
  billSubjectView,
  getReportSubjectView,
  type ReportSubjectView,
  type ReportSubjectViewOptions,
} from "./get-report-subject-view";

export type PublicReportData = InterviewReport & {
  /** インタビューの対象（議案・議題）の見出し */
  subject: ReportSubjectView;
  session_started_at: string;
  session_completed_at: string | null;
  characterCount: number;
};

/**
 * 公開レポートをIDから取得（認証不要）。公開していない・無いレポートなら null（404）
 *
 * 公開条件: is_public_by_admin = true AND is_public_by_user = true
 * 議題（AIインタビュー広場）のレポートは、ほかに議題がクローズ済みで、来訪者に見せる議題であること（K6）。
 * オープン中の議題・取り下げた議題・広場の機能フラグがオフのときは、同意済みでも出さない。
 *
 * @param options 広場の機能フラグ（結合テストでオンにする）
 */
export async function loadPublicReportById(
  reportId: string,
  options: ReportSubjectViewOptions = {}
): Promise<PublicReportData | null> {
  // uuid 列に別の形を渡すと DB がエラーを返すので、聞く前に 404 にする
  if (!isUuid(reportId)) return null;

  const report = await findPublicReportWithSessionById(reportId);
  if (!report) return null;

  const session = report.interview_sessions as {
    started_at: string;
    completed_at: string | null;
    interview_configs: {
      bill_id: string | null;
      interview_topic_id: string | null;
    } | null;
  } | null;

  if (!session?.interview_configs) {
    return null;
  }

  const subjectRef = subjectRefFromConfig(session.interview_configs);
  const subject =
    subjectRef.kind === "bill"
      ? billSubjectView(await findBillWithContentById(subjectRef.id))
      : await getReportSubjectView(subjectRef, options);
  if (!subject) return null;

  if (
    subjectRef.kind === "topic" &&
    !isTopicReportPublished({
      topicClosed: subject.topicStatus === "closed",
      isPublicByUser: report.is_public_by_user,
      isPublicByAdmin: report.is_public_by_admin,
    })
  ) {
    return null;
  }

  const messages = await findMessagesBySessionId(report.interview_session_id);
  const { interview_sessions: _, ...reportData } = report;

  return {
    ...reportData,
    subject,
    session_started_at: session.started_at,
    session_completed_at: session.completed_at,
    characterCount: messages
      .filter((m) => m.role === "user")
      .reduce((sum, m) => sum + m.content.length, 0),
  };
}

/**
 * 公開レポートをIDから取得（認証不要）
 * React cache()でリクエスト内のDB呼び出しを重複排除（メタデータとページで2回呼ぶため）
 */
export const getPublicReportById = cache(
  (reportId: string): Promise<PublicReportData | null> =>
    loadPublicReportById(reportId)
);
