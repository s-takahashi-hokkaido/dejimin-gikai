import { Badge } from "@/components/ui/badge";
import type { TopicStatus } from "../../shared/types/plaza-topic";
import {
  TOPIC_STATUS_LABELS,
  TOPIC_WITHDRAWN_LABEL,
} from "../../shared/utils/topic-status";

const STATUS_BADGE_VARIANTS = {
  draft: "outline",
  open: "default",
  closed: "secondary",
} as const satisfies Record<TopicStatus, string>;

/**
 * 議題の状態のバッジ。Server Component からも使う
 *
 * 運営者が取り下げた議題（P11）には、状態に並べて「取り下げ済み」を出す。
 */
export function TopicStatusBadge({
  status,
  withdrawn = false,
}: {
  status: TopicStatus;
  withdrawn?: boolean;
}) {
  return (
    <>
      <Badge variant={STATUS_BADGE_VARIANTS[status]}>
        {TOPIC_STATUS_LABELS[status]}
      </Badge>
      {withdrawn && (
        <Badge variant="destructive">{TOPIC_WITHDRAWN_LABEL}</Badge>
      )}
    </>
  );
}
