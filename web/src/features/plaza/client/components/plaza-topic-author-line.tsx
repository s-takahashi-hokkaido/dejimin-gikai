import { UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlazaTopicAuthor } from "../../shared/types/plaza-topic";
import { plazaTopicAuthorAffiliation } from "../../shared/utils/format-plaza-topic-author";

/**
 * 議題の作成者の行。「名前（会派）」、候補者は「名前（候補者）」
 *
 * 一覧のカードと議題詳細で同じ見た目にする。作成者は省略しない
 * （設計思想 2-2。誰の問いかが分かることが、設問の中立性の唯一の歯止め）。
 */
export function PlazaTopicAuthorLine({
  author,
  className,
}: {
  author: PlazaTopicAuthor;
  className?: string;
}) {
  const affiliation = plazaTopicAuthorAffiliation(author);

  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-sm text-mirai-text-secondary",
        className
      )}
    >
      <UserRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        <span className="sr-only">作成者：</span>
        <span className="font-bold">{author.displayName}</span>
        {affiliation && (
          <span className="text-mirai-text-muted">（{affiliation}）</span>
        )}
      </span>
    </p>
  );
}
