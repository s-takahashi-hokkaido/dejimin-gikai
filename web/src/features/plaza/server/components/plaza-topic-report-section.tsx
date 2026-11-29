import "server-only";

import {
  CalendarRange,
  Clock,
  FileText,
  MessageSquareText,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  PlazaReportPendingBadge,
  PlazaResponsesBadge,
} from "../../client/components/plaza-report-status-badges";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import type { PlazaTopicReport } from "../../shared/types/plaza-topic-report";
import {
  PLAZA_TOPIC_REPORT_ANCHOR,
  plazaTopicInsufficientNotice,
  plazaTopicResponsesBadge,
} from "../../shared/utils/build-plaza-topic-report";
import { formatPlazaTopicAuthor } from "../../shared/utils/format-plaza-topic-author";
import { formatPlazaTopicPeriod } from "../../shared/utils/format-plaza-topic-schedule";
import { PlazaTopicReportBody } from "./plaza-topic-report-body";

/**
 * クローズ済みの議題のレポートの欄（機能設計 §4-2・§4-7。P10）
 *
 * - 最上部に、作成者・実施期間・回答数を出す（レポートを議題から切り離して読まれても、誰の問いかが分かるように。設計思想 2-2）
 * - 完了したレポートは、回答数不足（1〜9件）なら本文の最上部に帯を出したうえで、そのまま出す（設計思想 2-9）
 * - 回答が0件なら「回答なし」、作成中（と、失敗した版しか無いとき）は「レポートを作成中です」
 * - 失敗・作成中の版の中身は出さない。作成者が編集・非公開にする手段も無い（設計思想 2-5）
 */
export function PlazaTopicReportSection({
  topic,
  report,
}: {
  topic: PlazaTopicDetail;
  report: PlazaTopicReport;
}) {
  const period = formatPlazaTopicPeriod(topic);
  const badge = plazaTopicResponsesBadge(report.status, report.responsesCount);

  return (
    <section
      id={PLAZA_TOPIC_REPORT_ANCHOR}
      aria-labelledby="plaza-topic-report-heading"
      className="my-8 flex scroll-mt-28 flex-col gap-5 rounded-2xl border border-black bg-white px-4 py-8 md:px-6"
    >
      <div className="flex flex-col gap-3">
        <h2
          id="plaza-topic-report-heading"
          className="flex items-center gap-2 text-xl font-bold"
        >
          <FileText className="h-5 w-5 shrink-0" aria-hidden />
          レポート
        </h2>

        <dl className="flex flex-col gap-2 rounded-xl bg-mirai-surface-grouped px-4 py-3 text-sm">
          <ReportMetaRow
            icon={<UserRound className="h-4 w-4" aria-hidden />}
            label="作成者"
          >
            <span className="font-bold">
              {formatPlazaTopicAuthor(topic.author)}
            </span>
          </ReportMetaRow>
          {period && (
            <ReportMetaRow
              icon={<CalendarRange className="h-4 w-4" aria-hidden />}
              label="実施期間"
            >
              {period}
            </ReportMetaRow>
          )}
          <ReportMetaRow
            icon={<MessageSquareText className="h-4 w-4" aria-hidden />}
            label="回答数"
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{report.responsesCount}件</span>
              {badge && <PlazaResponsesBadge badge={badge} />}
              <PlazaReportPendingBadge status={report.status} />
            </span>
          </ReportMetaRow>
        </dl>
      </div>

      <ReportStatusContent report={report} />
    </section>
  );
}

function ReportMetaRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:gap-3">
      <dt className="flex shrink-0 items-center gap-1.5 font-bold text-mirai-text-muted sm:w-24 sm:pt-px">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0 text-mirai-text-secondary">{children}</dd>
    </div>
  );
}

/** レポートの状態ごとの中身 */
function ReportStatusContent({ report }: { report: PlazaTopicReport }) {
  switch (report.status) {
    case "completed":
      return (
        <div className="flex flex-col gap-5">
          {report.insufficient && (
            <InsufficientNotice responsesCount={report.responsesCount} />
          )}
          {report.content && <PlazaTopicReportBody content={report.content} />}
          <p className="text-xs leading-relaxed text-mirai-text-muted">
            このレポートは、受付が終わった時点で完了していた{" "}
            {report.responsesCount}
            件の回答を、AIが要約・整理して自動で公開したものです。議題を出した人は、編集も非公開にすることもできません。
          </p>
        </div>
      );
    case "no_responses":
      return (
        <StatusMessage title="回答なし">
          受付が終わった時点で完了した回答が無かったため、レポートは作成していません。
        </StatusMessage>
      );
    case "in_progress":
      return (
        <StatusMessage title="レポートを作成中です" icon>
          受付が終わった時点で完了していた回答から、AIがレポートを作成しています。完成すると、このページに自動で公開されます。
        </StatusMessage>
      );
    case "failed":
      return (
        <StatusMessage title="レポートを作成中です" icon>
          レポートの作成に時間がかかっています。完成すると、このページに自動で公開されます。
        </StatusMessage>
      );
  }
}

/** 回答数不足の帯（機能設計 §4-7・設計思想 2-9）。レポートの本文の最上部に出す */
function InsufficientNotice({ responsesCount }: { responsesCount: number }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-xl border border-mirai-caution-border bg-mirai-caution-bg px-4 py-3 text-mirai-caution"
    >
      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="font-bold">
          {plazaTopicInsufficientNotice(responsesCount)}
        </p>
        <p className="text-sm leading-relaxed">
          少ない回答をもとにしたレポートです。全体の意見の傾向としてではなく、寄せられた声の一例として読んでください。
        </p>
      </div>
    </div>
  );
}

function StatusMessage({
  title,
  icon = false,
  children,
}: {
  title: string;
  icon?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-mirai-border px-4 py-10 text-center">
      {icon && (
        <Clock className="h-8 w-8 text-mirai-text-placeholder" aria-hidden />
      )}
      <p className="text-lg font-bold">{title}</p>
      <p className="max-w-md text-sm leading-relaxed text-mirai-text-secondary">
        {children}
      </p>
    </div>
  );
}
