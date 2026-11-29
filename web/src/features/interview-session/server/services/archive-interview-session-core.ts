import "server-only";

import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import { INTERVIEW_NOT_ACCEPTING_MESSAGE } from "@/features/chat/shared/utils/user-facing-error-message";
import type { PlazaFlagOptions } from "../../shared/utils/interview-accepts-responses";
import { updateInterviewSessionArchived } from "../repositories/interview-session-repository";
import {
  verifySessionOwnership,
  type LoaderDeps,
} from "../utils/verify-session-ownership";
import { assertSessionAcceptsResponses } from "./assert-interview-accepts-responses";

export interface ArchiveInterviewSessionResult {
  success: boolean;
  error?: string;
}

/**
 * インタビューセッションをアーカイブするコアロジック
 * テストからはDIで認証を差し替え可能
 */
export async function archiveInterviewSessionCore(
  sessionId: string,
  deps?: LoaderDeps & PlazaFlagOptions
): Promise<ArchiveInterviewSessionResult> {
  const ownershipResult = await verifySessionOwnership(sessionId, deps);

  if (!ownershipResult.authorized) {
    return { success: false, error: ownershipResult.error };
  }

  try {
    // 受付を終えた議題のセッションは、やり直し（アーカイブ）もさせない（P7。クローズ後は回答を動かさない）
    await assertSessionAcceptsResponses(sessionId, deps);
  } catch (error) {
    if (
      error instanceof ChatError &&
      error.code === ChatErrorCode.INTERVIEW_NOT_ACCEPTING
    ) {
      return { success: false, error: INTERVIEW_NOT_ACCEPTING_MESSAGE };
    }
    console.error("Failed to check interview session subject:", error);
    return { success: false, error: "アーカイブに失敗しました" };
  }

  try {
    await updateInterviewSessionArchived(sessionId);
  } catch (error) {
    console.error("Failed to archive interview session:", error);
    return { success: false, error: "アーカイブに失敗しました" };
  }

  return { success: true };
}
