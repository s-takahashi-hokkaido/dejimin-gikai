import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  PlazaTopicReportStatus,
  PlazaTopicResponsesBadge,
} from "../../shared/types/plaza-topic-report";

const RESPONSES_BADGE_LABELS: Record<PlazaTopicResponsesBadge, string> = {
  no_responses: "回答なし",
  insufficient: "回答数不足",
};

/**
 * 回答数のバッジ（「回答なし」「回答数不足」）。レポート一覧のカードとレポートの見出しで同じ見た目にする
 *
 * 回答数不足は、注意の色で目立たせる（設計思想 2-9。回答が少ないことを一目で分かるようにする）。
 */
export function PlazaResponsesBadge({
  badge,
  className,
}: {
  badge: PlazaTopicResponsesBadge;
  className?: string;
}) {
  return (
    <Badge
      variant="muted"
      className={cn(
        badge === "insufficient" &&
          "border-mirai-caution-border bg-mirai-caution-bg font-bold text-mirai-caution",
        className
      )}
    >
      {RESPONSES_BADGE_LABELS[badge]}
    </Badge>
  );
}

/**
 * レポートがまだ出ていないことのバッジ（作成中・失敗のとき）。完了・回答なしでは出さない
 *
 * 失敗した版しか無いときも、来訪者には「作成中」と出す（運営者が再実行する。P9）。
 */
export function PlazaReportPendingBadge({
  status,
}: {
  status: PlazaTopicReportStatus;
}) {
  if (status !== "in_progress" && status !== "failed") return null;
  return <Badge variant="outline">レポート作成中</Badge>;
}
