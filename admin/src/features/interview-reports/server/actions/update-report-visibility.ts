"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/features/auth/server/lib/auth-server";
import {
  type InterviewSubjectRef,
  parseInterviewSubjectRef,
} from "@/features/interview-config/shared/utils/interview-subject-ref";
import {
  invalidateWebCache,
  WEB_CACHE_TAGS,
} from "@/lib/utils/cache-invalidation";
import {
  responseDetailPath,
  responseListPath,
} from "../../shared/utils/response-paths";
import { updateReportVisibility } from "../repositories/interview-report-repository";

interface UpdateReportVisibilityParams {
  reportId: string;
  isPublic: boolean;
  /** 回答の対象（議案か議題）。再検証するパスを決める */
  subject: InterviewSubjectRef;
  sessionId: string;
}

interface UpdateReportVisibilityResult {
  success: boolean;
  error?: string;
}

/**
 * 個別レポートの公開可否（is_public_by_admin）を切り替える
 *
 * 運営者だけ（canChangeReportVisibility と同じ判定）。議員・出馬者は、自分の議題の回答でも切り替えられない。
 */
export async function updateReportVisibilityAction(
  params: UpdateReportVisibilityParams
): Promise<UpdateReportVisibilityResult> {
  await requireAdmin();

  const { reportId, isPublic, sessionId } = params;
  const subject = parseInterviewSubjectRef(params.subject);

  if (!reportId) {
    return {
      success: false,
      error: "レポートIDが必要です",
    };
  }

  if (!subject) {
    return {
      success: false,
      error: "レポートの対象が正しくありません",
    };
  }

  try {
    await updateReportVisibility(reportId, isPublic);

    // Revalidate the detail page and list page
    revalidatePath(responseDetailPath(subject, sessionId));
    revalidatePath(responseListPath(subject));
    revalidateTag("public-interview-reports");
    // admin の revalidateTag は admin 内のキャッシュにしか効かない。
    // web の議案一覧が持つ回答数・公開レポートのキャッシュは HTTP 経由で無効化する。
    // 議題の個別レポートの公開ページと、議題詳細のレポートの引用リンク（公開した個別レポートへ張る。P10）は、
    // 広場の画面と同じく plaza-topics のタグで読む（P3 で決めたこと）
    await invalidateWebCache(
      subject.kind === "bill"
        ? [WEB_CACHE_TAGS.PUBLIC_INTERVIEW_REPORTS]
        : [WEB_CACHE_TAGS.PUBLIC_INTERVIEW_REPORTS, WEB_CACHE_TAGS.PLAZA_TOPICS]
    );

    return { success: true };
  } catch (error) {
    console.error("Error updating report visibility:", error);
    return {
      success: false,
      error: "公開状態の更新に失敗しました",
    };
  }
}
