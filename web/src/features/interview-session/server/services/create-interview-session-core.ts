import "server-only";

import { getChatSupabaseUser } from "@/features/chat/server/utils/supabase-server";
import type { InterviewSession } from "../../shared/types";
import type { PlazaFlagOptions } from "../../shared/utils/interview-accepts-responses";
import { createInterviewSessionRecord } from "../repositories/interview-session-repository";
import { assertConfigAcceptsResponses } from "./assert-interview-accepts-responses";
import type { LoaderDeps } from "../utils/verify-session-ownership";

/**
 * インタビューセッション作成のコアロジック
 * テストからはDIで認証を差し替え可能
 */
export async function createInterviewSessionCore({
  interviewConfigId,
  deps,
}: {
  interviewConfigId: string;
  deps?: LoaderDeps & PlazaFlagOptions;
}): Promise<InterviewSession> {
  const getUser = deps?.getUser ?? getChatSupabaseUser;
  const {
    data: { user },
    error: getUserError,
  } = await getUser();

  if (getUserError || !user) {
    throw new Error(
      `Failed to get user: ${getUserError?.message || "User not found"}`
    );
  }

  // 議題はオープン中だけ回答を受け付ける（P7）。議案はこれまでどおり
  await assertConfigAcceptsResponses(interviewConfigId, deps);

  return await createInterviewSessionRecord({
    interviewConfigId,
    userId: user.id,
  });
}
