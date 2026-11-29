import "server-only";
import { Badge } from "@/components/ui/badge";
import { AnalysisReport } from "@/features/topic-analysis/client/components/analysis-report";
import { formatJstDateTime } from "@/lib/utils/format-jst-date-time";
import { RetryTopicReportButton } from "../../client/components/retry-topic-report-button";
import {
  describeTopicReport,
  TOPIC_REPORT_STATE_LABELS,
  type TopicReportSummary,
} from "../../shared/utils/describe-topic-report";
import { canStartTopicReportManually } from "../../shared/utils/summarize-topic-report";
import type { TopicReportView } from "../loaders/load-topic-report";

const STATE_BADGE_VARIANTS = {
  in_progress: "outline",
  completed: "default",
  failed: "destructive",
  no_responses: "secondary",
  withdrawn: "secondary",
} as const satisfies Record<TopicReportSummary["kind"], string>;

/**
 * 議題詳細のレポートの欄（クローズした議題だけに出す。P9）
 *
 * 状態（作成中・完了・失敗・回答なし）と、完了したレポートの本文を出す。ほかの人の議題のレポートも読める（K1）。
 * レポートの編集・非公開化の操作は、作成者にも運営者にも出さない（設計思想 2-5）。
 * 失敗したとき（と、作成が始まる前にサーバーが止まったとき）の再実行と、失敗の理由（技術的な内容）は、運営者だけに出す
 * （押せるかどうかは Server Action でも確かめる）。
 * 取り下げた議題（P11）のレポートは来訪者に出さず、新しく作ることも再実行することもない。欄は運営者にだけ出る（loadTopicReport）。
 */
export function TopicReportSection({
  topicId,
  title,
  view,
  canRetry,
}: {
  topicId: string;
  title: string;
  view: TopicReportView;
  /** 再実行の操作と失敗の理由を出すか（運営者） */
  canRetry: boolean;
}) {
  const { summary, report, lastErrorMessage, withdrawn } = view;

  return (
    <section
      aria-labelledby="topic-report-heading"
      className="mb-6 rounded-lg border bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2
              id="topic-report-heading"
              className="font-semibold text-gray-900"
            >
              レポート
            </h2>
            <Badge variant={STATE_BADGE_VARIANTS[summary.kind]}>
              {TOPIC_REPORT_STATE_LABELS[summary.kind]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {describeTopicReport(summary, { withdrawn })}
          </p>
          {report?.version.completed_at && (
            <p className="mt-1 text-sm text-gray-600">
              完了:{" "}
              <time dateTime={report.version.completed_at}>
                {formatJstDateTime(report.version.completed_at)}
              </time>
            </p>
          )}
          {summary.kind === "failed" && canRetry && lastErrorMessage && (
            <p className="mt-1 break-words text-sm text-red-700">
              最後の失敗の理由: {lastErrorMessage}
            </p>
          )}
        </div>
        {canRetry && !withdrawn && canStartTopicReportManually(summary) && (
          <RetryTopicReportButton
            topicId={topicId}
            title={title}
            isFirstRun={summary.kind === "in_progress"}
          />
        )}
      </div>

      {report && (
        <div className="mt-4">
          <AnalysisReport version={report.version} topics={report.topics} />
        </div>
      )}
    </section>
  );
}
