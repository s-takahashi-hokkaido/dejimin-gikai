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
 * 取り下げた議題（P11）では、まだ作成が始まっていないときと失敗したときを「作成しない」（withdrawn）にする。
 * 取り下げた議題のレポートは作らない（再実行もしない）ので、待っても始まらず、再実行の操作も出さない。
 *
 * @param versions 議題の分析のバージョン（失敗したときに、自動の再実行が残っているかを決める）
 * @param completedIntermediateResults 完了したバージョンの中間結果（完了のときだけ）
 * @param withdrawn 運営者が議題を取り下げたか
 */
export function summarizeTopicReport({
  state,
  versions,
  completedIntermediateResults = null,
  withdrawn = false,
}: {
  state: TopicReportState;
  versions: readonly { status: string }[];
  completedIntermediateResults?: unknown;
  withdrawn?: boolean;
}): TopicReportSummary | null {
  switch (state.kind) {
    case "not_closed":
      return null;
    case "no_responses":
      return { kind: "no_responses" };
    case "in_progress":
      if (withdrawn && versions.length === 0) {
        return { kind: "withdrawn" };
      }
      return { kind: "in_progress", waiting: versions.length === 0 };
    case "failed":
      if (withdrawn) {
        return { kind: "withdrawn" };
      }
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
