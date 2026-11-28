import type { AdminRole } from "@/features/auth/shared/utils/role";

/**
 * 個別レポートの公開可否（`is_public_by_admin`）を切り替えられるか
 *
 * 運営者だけ。議員・出馬者には、議案でも AIインタビュー広場の議題でも出さない
 * （議題の作成者が、自分に不利な回答を隠せないようにする。機能設計 §5-2）。
 * Server Action（update-report-visibility.ts）は先頭の requireAdmin で同じ判定をする。
 */
export function canChangeReportVisibility(role: AdminRole): boolean {
  return role === "admin";
}
