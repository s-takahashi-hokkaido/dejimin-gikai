import { CalendarRange, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { PlazaReportListItem } from "../../shared/types/plaza-topic-report";
import { plazaTopicReportHref } from "../../shared/utils/build-plaza-topic-report";
import { formatPlazaTopicPeriod } from "../../shared/utils/format-plaza-topic-schedule";
import { PlazaTopicAuthorLine } from "./plaza-topic-author-line";
import {
  PlazaReportPendingBadge,
  PlazaResponsesBadge,
} from "./plaza-report-status-badges";

/**
 * レポート一覧（/plaza/reports）のカード（機能設計 §4-3。P10）
 *
 * タイトル・作成者・実施期間・回答数と、0件なら「回答なし」、1〜9件なら「回答数不足」のバッジを出す。
 * 作成者は省略しない（設計思想 2-2）。回答数不足は隠さない（設計思想 2-9）。
 * 見た目は広場トップの議題カードにそろえる。リンク先は議題詳細のレポートの位置。
 */
export function PlazaReportCard({ report }: { report: PlazaReportListItem }) {
  const period = formatPlazaTopicPeriod(report);

  return (
    <Card className="overflow-hidden border border-black shadow-none transition-colors hover:bg-muted/50">
      <Link
        href={plazaTopicReportHref(report.id)}
        className="flex flex-col gap-2 p-4"
      >
        {(report.badge || report.status !== "completed") && (
          <div className="flex flex-wrap gap-1.5">
            {report.badge && <PlazaResponsesBadge badge={report.badge} />}
            <PlazaReportPendingBadge status={report.status} />
          </div>
        )}

        <h3 className="text-base font-bold leading-relaxed">{report.title}</h3>

        <PlazaTopicAuthorLine author={report.author} />

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-mirai-text-muted">
          {period && (
            <p className="flex items-center gap-1.5">
              <CalendarRange className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="sr-only">実施期間：</span>
              {period}
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <MessageSquareText className="h-3.5 w-3.5 shrink-0" aria-hidden />
            回答 {report.responsesCount}件
          </p>
        </div>
      </Link>
    </Card>
  );
}
