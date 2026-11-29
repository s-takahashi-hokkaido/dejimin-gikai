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
  TopicAnalysisTopic,
  TopicAnalysisVersion,
} from "@/features/topic-analysis/shared/types";
import type { PlazaTopic } from "../../shared/types/plaza-topic";
import type { TopicReportSummary } from "../../shared/utils/describe-topic-report";
import { summarizeTopicReport } from "../../shared/utils/summarize-topic-report";
import {
  canViewTopicReport,
  type TopicActor,
} from "../../shared/utils/topic-permissions";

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
  /** 運営者が議題を取り下げたか（P11）。取り下げた議題のレポートは来訪者に出さない */
  withdrawn: boolean;
};

/**
 * 議題のレポートの状態と、完了したレポートの本文を読む（クローズしていないか、読めなければ null）
 *
 * 議題を見てよいか（ほかの人の下書きでないか）は、呼び出し側で loadViewableTopic により確かめておく。
 * レポートは、ほかの人の議題のものも読める（K1）。取り下げた議題のレポートは、運営者だけが読める（canViewTopicReport）。
 */
export async function loadTopicReport(
  actor: TopicActor,
  topic: Pick<
    PlazaTopic,
    "id" | "authorUserId" | "status" | "closedAt" | "withdrawnAt"
  >
): Promise<TopicReportView | null> {
  if (
    topic.status !== "closed" ||
    !topic.closedAt ||
    !canViewTopicReport(actor, topic)
  ) {
    return null;
  }
  const withdrawn = topic.withdrawnAt !== null;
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

  const [version, topics] =
    state.kind === "completed"
      ? await Promise.all([
          findVersionById(state.versionId),
          findTopicsByVersionId(state.versionId),
        ])
      : [null, []];

  const summary = summarizeTopicReport({
    state,
    versions,
    completedIntermediateResults: version?.intermediate_results ?? null,
    withdrawn,
  });
  if (!summary) {
    return null;
  }

  return {
    summary,
    report: version ? { version, topics } : null,
    // 新しい順に読んでいるので、先頭が最後に試したバージョン
    lastErrorMessage:
      summary.kind === "failed" ? (versions[0]?.error_message ?? null) : null,
    withdrawn,
  };
}
