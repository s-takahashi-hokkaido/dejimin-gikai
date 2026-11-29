import { isTopicReportPublished } from "@/features/interview-report/shared/utils/report-access";

/**
 * 個別レポートに共感のリアクション（「参考になった」など）をしてよいか
 *
 * 公開しているレポートだけにできる。
 * - 議案: 本人の公開（is_public_by_user）と運営者の公開（is_public_by_admin）がそろっている（これまでどおり）
 * - 議題（AIインタビュー広場）: ほかに議題がクローズ済みで、取り下げていないこと。広場の機能フラグがオンのときだけ（K6）
 */
export function canReactToReport({
  found,
  isPublicByUser,
  isPublicByAdmin,
  topic,
  plazaEnabled,
}: {
  found: boolean;
  isPublicByUser: boolean;
  isPublicByAdmin: boolean;
  topic: { status: string; withdrawnAt: string | null } | null;
  plazaEnabled: boolean;
}): boolean {
  if (!found) return false;
  if (!topic) return isPublicByUser && isPublicByAdmin;
  return isTopicReportPublished({
    topicClosed:
      plazaEnabled && topic.status === "closed" && topic.withdrawnAt === null,
    isPublicByUser,
    isPublicByAdmin,
  });
}
