"use server";

import { revalidateTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { verifySessionOwnership } from "@/features/interview-session/server/utils/verify-session-ownership";
import {
  findReportBySessionId,
  updateReportPublicSetting,
} from "../repositories/interview-report-repository";

interface UpdatePublicSettingResult {
  success: boolean;
  error?: string;
}

/**
 * インタビューレポートの公開設定を更新する（本人の同意。is_public_by_user）
 */
export async function updatePublicSetting(
  sessionId: string,
  isPublic: boolean
): Promise<UpdatePublicSettingResult> {
  const ownershipResult = await verifySessionOwnership(sessionId);

  if (!ownershipResult.authorized) {
    return { success: false, error: ownershipResult.error };
  }

  try {
    const report = await findReportBySessionId(sessionId);
    await updateReportPublicSetting(report.id, isPublic);
    revalidateTag(CACHE_TAGS.PUBLIC_INTERVIEW_REPORTS);
    // 議題（AIインタビュー広場）のレポートの引用は、公開した個別レポートへ張る（P10）。
    // その一覧は plaza-topics のタグでキャッシュしているので、公開を切り替えたら更新する
    // （議案のレポートでも更新するが、広場のキャッシュを読み直すだけで害は無い）
    revalidateTag(CACHE_TAGS.PLAZA_TOPICS);
    return { success: true };
  } catch {
    return { success: false, error: "公開設定の更新に失敗しました" };
  }
}
