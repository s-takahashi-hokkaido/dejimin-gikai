import type { InterviewSubjectRef } from "@/features/interview-config/shared/utils/interview-subject-ref";
import type { InterviewSessionWithDetails } from "../../shared/types";
import { calculatePaginationRange } from "../../shared/utils/pagination-utils";
import {
  countInterviewSessionsByConfigId,
  findInterviewConfigIdBySubject,
  findInterviewMessageCounts,
  findInterviewSessionsWithReport,
} from "../repositories/interview-report-repository";

export const SESSIONS_PER_PAGE = 30;

/**
 * 対象（議案か議題）の回答（インタビューセッション）を、新しい順に1ページ分読む
 *
 * 認可はしない。議題の回答は、呼び出し側（plaza-topics の loader）で読んでよいかを確かめてから呼ぶ。
 */
export async function getInterviewSessions(
  subject: InterviewSubjectRef,
  page = 1
): Promise<InterviewSessionWithDetails[]> {
  const config = await findInterviewConfigIdBySubject(subject);

  if (!config) {
    return [];
  }

  // ページネーション計算
  const { from, to } = calculatePaginationRange(page, SESSIONS_PER_PAGE);

  // セッション一覧を取得
  let sessions: Awaited<ReturnType<typeof findInterviewSessionsWithReport>>;
  try {
    sessions = await findInterviewSessionsWithReport(config.id, from, to);
  } catch (error) {
    console.error("Failed to fetch interview sessions:", error);
    return [];
  }

  // 全セッションのメッセージ数を一括取得（RPCで1クエリ集計）
  const sessionIds = sessions.map((s) => s.id);
  let messageCounts:
    | Awaited<ReturnType<typeof findInterviewMessageCounts>>
    | undefined;
  try {
    messageCounts = await findInterviewMessageCounts(sessionIds);
  } catch (error) {
    console.error("Failed to fetch message counts:", {
      error,
      sessionIds,
    });
  }

  // セッションIDごとのメッセージ数をマップに変換（missing sessions default to 0）
  const countMap = new Map<string, number>();
  for (const id of sessionIds) {
    countMap.set(id, 0);
  }
  for (const row of messageCounts || []) {
    countMap.set(row.interview_session_id, Number(row.message_count));
  }

  // セッションにメッセージ数を付与
  const sessionsWithDetails: InterviewSessionWithDetails[] = sessions.map(
    (session) => {
      // interview_reportは配列で返ってくるので最初の要素を取得
      const report = Array.isArray(session.interview_report)
        ? session.interview_report[0] || null
        : session.interview_report;

      return {
        ...session,
        message_count: countMap.get(session.id) || 0,
        interview_report: report,
      };
    }
  );

  return sessionsWithDetails;
}

/** 対象（議案か議題）の回答（インタビューセッション）の件数 */
export async function getInterviewSessionsCount(
  subject: InterviewSubjectRef
): Promise<number> {
  const config = await findInterviewConfigIdBySubject(subject);

  if (!config) {
    return 0;
  }

  try {
    return await countInterviewSessionsByConfigId(config.id);
  } catch (error) {
    console.error("Failed to fetch session count:", error);
    return 0;
  }
}
