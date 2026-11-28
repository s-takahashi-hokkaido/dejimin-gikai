import { CalendarClock, UserRound } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import { formatDateWithWeekday } from "@/lib/utils/date";
import type { PlazaTopicListItem } from "../../shared/types/plaza-topic";
import { plazaTopicAuthorAffiliation } from "../../shared/utils/format-plaza-topic-author";

/**
 * 広場トップの議題カード（機能設計 §4-3）
 *
 * タイトル・作成者の名前と会派（候補者は「候補者」）・締め切り日を出す。
 * 作成者は省略しない（設計思想 2-2。誰の問いかが分かることが、設問の中立性の唯一の歯止め）。
 * 見た目は議案一覧のカード（BillSearchCard）にそろえる。
 */
export function PlazaTopicCard({ topic }: { topic: PlazaTopicListItem }) {
  const affiliation = plazaTopicAuthorAffiliation(topic.author);
  const closesOn = topic.closesAt ? formatDateWithWeekday(topic.closesAt) : "";

  return (
    <Card className="overflow-hidden border border-black shadow-none transition-colors hover:bg-muted/50">
      <Link
        href={getSubjectDetailLink({ kind: "topic", id: topic.id })}
        className="flex flex-col gap-2 p-4"
      >
        {/* タイトルは省略しない。何を問われているかが読めないと選べない */}
        <h3 className="text-base font-bold leading-relaxed">{topic.title}</h3>

        <p className="flex items-start gap-1.5 text-sm text-mirai-text-secondary">
          <UserRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            <span className="sr-only">作成者：</span>
            <span className="font-bold">{topic.author.displayName}</span>
            {affiliation && (
              <span className="text-mirai-text-muted">（{affiliation}）</span>
            )}
          </span>
        </p>

        {closesOn && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-mirai-text-muted">
            <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {closesOn} 締め切り
          </p>
        )}
      </Link>
    </Card>
  );
}
