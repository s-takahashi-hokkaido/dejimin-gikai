import "server-only";
import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { resolveTopicReportState } from "@dejimin-gikai/shared/topic-report";
import {
  countCompletedInterviewSessions,
  findTopicsByVersionId,
  findVersionById,
  findVersionStatusesBySubject,
} from "@/features/topic-analysis/server/repositories/topic-analysis-repository";
import type {
  IntermediateResults,
  TopicAnalysisTopic,
  TopicAnalysisVersion,
} from "@/features/topic-analysis/shared/types";
import { decideTopicAnalysisStart } from "@/features/topic-analysis/shared/utils/topic-analysis-start";
import type { PlazaTopic } from "../../shared/types/plaza-topic";
import type { TopicReportSummary } from "../../shared/utils/describe-topic-report";

/** 議題詳細のレポートの欄に出すもの */
export type TopicReportView = {
  summary: TopicReportSummary;
  /** 完了したレポート（完了のときだけ） */
  report: {
    version: TopicAnalysisVersion;
    topics: TopicAnalysisTopic[];
  } | null;
  /** 最後に失敗した理由（失敗のときだけ。運営者が原因を見るため） */
  lastErrorMessage: string | null;
};

/** 中間結果から、分析に含めたインタビューの数を読む */
function readSessionsCount(version: TopicAnalysisVersion): number | null {
  const results = version.intermediate_results as IntermediateResults | null;
  return typeof results?.sessions_count === "number"
    ? results.sessions_count
    : null;
}

/**
 * 議題のレポートの状態と、完了したレポートの本文を読む（クローズしていなければ null）
 *
 * 議題を見てよいか（ほかの人の下書きでないか）は、呼び出し側で loadViewableTopic により確かめておく。
 * レポートは、ほかの人の議題のものも読める（K1）。
 */
export async function loadTopicReport(
  topic: Pick<PlazaTopic, "id" | "status" | "closedAt">
): Promise<TopicReportView | null> {
  if (topic.status !== "closed" || !topic.closedAt) {
    return null;
  }
  const subject: InterviewSubjectRef = { kind: "topic", id: topic.id };
  const versions = await findVersionStatusesBySubject(subject);
  // 完了した回答の数は、バージョンが1つも無いとき（回答なしか、始まるのを待っているか）だけ要る
  const completedResponsesCount =
    versions.length === 0
      ? await countCompletedInterviewSessions(subject, {
          completedBefore: topic.closedAt,
        })
      : 0;

  const state = resolveTopicReportState({
    topicStatus: topic.status,
    completedResponsesCount,
    versions,
  });

  switch (state.kind) {
    case "not_closed":
      return null;
    case "in_progress":
    case "no_responses":
      return {
        summary: { kind: state.kind },
        report: null,
        lastErrorMessage: null,
      };
    case "failed":
      return {
        summary: {
          kind: "failed",
          attempts: state.attempts,
          willAutoRetry: decideTopicAnalysisStart(versions, "auto") === "start",
        },
        report: null,
        // 新しい順に読んでいるので、先頭が最後に試したバージョン
        lastErrorMessage: versions[0]?.error_message ?? null,
      };
    case "completed": {
      const [version, topics] = await Promise.all([
        findVersionById(state.versionId),
        findTopicsByVersionId(state.versionId),
      ]);
      if (!version) {
        // 状態を読んでから本文を読むまでの間に見つからなくなった。ふつうは起きないので、作成中と同じに扱う
        return {
          summary: { kind: "in_progress" },
          report: null,
          lastErrorMessage: null,
        };
      }
      return {
        summary: {
          kind: "completed",
          sessionsCount: readSessionsCount(version),
        },
        report: { version, topics },
        lastErrorMessage: null,
      };
    }
  }
}
