import { roleLabels } from "@/features/interview-reports/shared/constants";

/** 属性が分からないときの表記。LLM に推測で補わせないため、空にせず明示する */
export const UNKNOWN_OPINION_STANCE = "不明";

/**
 * 意見の行に添える、回答者の「立場」（D3 §6-1・§6-2）
 *
 * interview_report の role（4分類）と role_title から作る。例: 「暮らしに影響（子育て中の親）」。
 * 議題の step4（論点別レポート）で、意見の行に `立場: ...` として渡す。
 */
export function formatOpinionStance(
  role: string | null | undefined,
  roleTitle: string | null | undefined
): string {
  const label = role
    ? ((roleLabels as Record<string, string>)[role] ?? role)
    : null;
  const title = roleTitle?.trim() || null;

  if (label && title) {
    return `${label}（${title}）`;
  }
  return label ?? title ?? UNKNOWN_OPINION_STANCE;
}
