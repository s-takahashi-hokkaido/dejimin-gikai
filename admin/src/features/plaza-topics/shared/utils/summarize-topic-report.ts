import type { TopicReportState } from "@dejimin-gikai/shared/topic-report";
import { decideTopicAnalysisStart } from "@/features/topic-analysis/shared/utils/topic-analysis-start";
import type { TopicReportSummary } from "./describe-topic-report";

/** 論点分析の中間結果から、分析に含めたインタビューの数を読む。読めなければ null */
export function readTopicReportSessionsCount(
  intermediateResults: unknown
): number | null {
  if (typeof intermediateResults !== "object" || intermediateResults === null) {
    return null;
  }
  const count = (intermediateResults as { sessions_count?: unknown })
    .sessions_count;
  return typeof count === "number" ? count : null;
}

/** 運営者が、いまレポートの作成を始められる（再実行できる）状態か */
export function canStartTopicReportManually(
  summary: TopicReportSummary
): boolean {
  return (
    summary.kind === "failed" ||
    (summary.kind === "in_progress" && summary.waiting)
  );
}

/**
 * レポートの状態（resolveTopicReportState の結果）を、管理画面に出す形にする（クローズ前は null）
 *
 * @param versions 議題の分析のバージョン（失敗したときに、自動の再実行が残っているかを決める）
 * @param completedIntermediateResults 完了したバージョンの中間結果（完了のときだけ）
 */
export function summarizeTopicReport({
  state,
  versions,
  completedIntermediateResults = null,
}: {
  state: TopicReportState;
  versions: readonly { status: string }[];
  completedIntermediateResults?: unknown;
}): TopicReportSummary | null {
  switch (state.kind) {
    case "not_closed":
      return null;
    case "no_responses":
      return { kind: "no_responses" };
    case "in_progress":
      return { kind: "in_progress", waiting: versions.length === 0 };
    case "failed":
      return {
        kind: "failed",
        attempts: state.attempts,
        willAutoRetry: decideTopicAnalysisStart(versions, "auto") === "start",
      };
    case "completed":
      return {
        kind: "completed",
        sessionsCount: readTopicReportSessionsCount(
          completedIntermediateResults
        ),
      };
  }
}
