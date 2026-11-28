import "server-only";

import {
  type InterviewSubjectRef,
  subjectRefFromConfig,
} from "@dejimin-gikai/shared/interview-subject";
import type { InterviewSession } from "../../shared/types";
import { findInterviewSessionWithConfigById } from "../repositories/interview-session-repository";
import {
  getAuthenticatedUser,
  isSessionOwner,
  type LoaderDeps,
} from "../utils/verify-session-ownership";

export type InterviewSessionWithSubject = InterviewSession & {
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
  /** 議案のときの議案の ID。議題のときは null（P4 より前の形を残している） */
  bill_id: string | null;
};

/**
 * セッションIDからインタビューセッション詳細を取得（完了済みセッション含む）
 * 認可チェック: セッションの所有者のみがセッション情報を取得できる
 */
export async function getInterviewSessionById(
  sessionId: string,
  deps?: LoaderDeps
): Promise<InterviewSessionWithSubject | null> {
  const authResult = await getAuthenticatedUser(deps);

  if (!authResult.authenticated) {
    console.error("Failed to get user:", authResult.error);
    return null;
  }

  const { userId } = authResult;

  let session: Awaited<ReturnType<typeof findInterviewSessionWithConfigById>>;
  try {
    session = await findInterviewSessionWithConfigById(sessionId);
  } catch (error) {
    console.error("Failed to fetch interview session:", error);
    return null;
  }

  // 認可チェック: セッションの所有者と現在のユーザーが一致するか
  if (!isSessionOwner(session.user_id, userId)) {
    console.error("Unauthorized access to interview session");
    return null;
  }

  // interview_configsから対象（議案か議題か）を読む
  const interviewConfig = session.interview_configs;
  if (!interviewConfig) {
    console.error("Interview config not found for session");
    return null;
  }

  let subject: InterviewSubjectRef;
  try {
    subject = subjectRefFromConfig(interviewConfig);
  } catch (error) {
    console.error("Invalid interview config subject for session:", error);
    return null;
  }

  // セッションデータを返す（対象を追加）
  const { interview_configs: _, ...sessionData } = session;
  return {
    ...sessionData,
    subject,
    bill_id: subject.kind === "bill" ? subject.id : null,
  };
}
