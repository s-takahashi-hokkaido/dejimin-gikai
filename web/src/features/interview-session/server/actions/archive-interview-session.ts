"use server";

import {
  type ArchiveInterviewSessionResult,
  archiveInterviewSessionCore,
} from "../services/archive-interview-session-core";

/**
 * インタビューセッションをアーカイブする
 * アーカイブされたセッションは「やり直し」として扱われ、新しいセッションを開始できる
 *
 * 処理は archiveInterviewSessionCore（所有者の確認・受付中かの確認・アーカイブ）。
 * 受付を終えた議題のセッションはアーカイブしない
 */
export async function archiveInterviewSession(
  sessionId: string
): Promise<ArchiveInterviewSessionResult> {
  return archiveInterviewSessionCore(sessionId);
}
