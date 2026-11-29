import "server-only";
import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import {
  failStaleVersion,
  findActiveTopicVersions,
} from "@/features/topic-analysis/server/repositories/topic-analysis-repository";
import {
  createTopicAnalysisVersion,
  executeAnalysisPipeline,
  type TopicAnalysisDeps,
  type TopicAnalysisStart,
} from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import {
  isTopicAnalysisVersionStale,
  TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS,
  TOPIC_ANALYSIS_STALE_MESSAGE,
  TOPIC_ANALYSIS_STALE_MINUTES,
} from "@/features/topic-analysis/shared/utils/topic-analysis-start";
import {
  buildTopicExpiredCloseRecord,
  isTopicExpired,
} from "../../shared/utils/topic-lifecycle";
import { invalidatePlazaWebCache } from "../lib/invalidate-plaza-web-cache";
import {
  closeExpiredTopic,
  findOpenTopicDeadlines,
  findTopicIdsAwaitingReport,
} from "../repositories/plaza-topic-repository";

/**
 * 議題のレポート（論点分析）を、クローズの後に自動で作る（P9。機能設計 §6、設計思想 2-5・2-10）
 *
 * 分析は同じプロセスの中で順に走らせる（executeAnalysisPipeline）。呼び出し側は、応答を返した後に
 * `after()` から呼ぶ。分析には数分かかるので、操作や内部 API の応答を待たせないため。
 */

/** 差し替えられる外部依存。テストでは LLM と web のキャッシュの更新を差し替える */
export type TopicReportDeps = TopicAnalysisDeps & {
  /** 省略すると invalidatePlazaWebCache を使う */
  invalidateWebCache?: () => Promise<void>;
};

function topicSubject(topicId: string): InterviewSubjectRef {
  return { kind: "topic", id: topicId };
}

/**
 * 作ったバージョンの分析を最後まで走らせる。完了したら true、失敗したら false
 *
 * 終わったら（完了でも失敗でも）web のキャッシュを更新する。完了したレポートはそのまま公開される（設計思想 2-5）。
 */
export async function runTopicReportVersion(
  topicId: string,
  versionId: string,
  deps: TopicReportDeps = {}
): Promise<boolean> {
  try {
    await executeAnalysisPipeline(versionId, topicSubject(topicId), deps);
    return true;
  } catch (error) {
    // 失敗の理由は executeAnalysisPipeline がバージョンに書く
    console.error(
      `[TopicReport] Analysis failed. topic=${topicId} version=${versionId}`,
      error
    );
    return false;
  } finally {
    await (deps.invalidateWebCache ?? invalidatePlazaWebCache)();
  }
}

/** 自動でレポートを作った結果 */
export type TopicReportRunResult =
  | Exclude<TopicAnalysisStart, { status: "created" }>
  | { status: "completed"; versionId: string };

/**
 * 議題のレポートを自動で作る（クローズの直後と、定期実行から呼ぶ）
 *
 * 失敗したら、試した回数が上限（K9: 最初の1回と自動の再実行2回）に達するまで、続けて作り直す。
 * 上限に達したら失敗のまま残し、運営者の再実行を待つ（`attempts_exhausted`）。
 * 作成中・完了のバージョンがあれば何もしない（二重に走らせない）。
 */
export async function runTopicReport(
  topicId: string,
  deps: TopicReportDeps = {}
): Promise<TopicReportRunResult> {
  for (;;) {
    const start = await createTopicAnalysisVersion(topicId, { mode: "auto" });
    if (start.status !== "created") {
      return start;
    }
    if (await runTopicReportVersion(topicId, start.versionId, deps)) {
      return { status: "completed", versionId: start.versionId };
    }
    // 失敗した。次の周で、上限に達していなければ新しいバージョンで作り直す
  }
}

/** 定期実行の下準備の結果 */
export type ScheduledTopicReportsPlan = {
  /** 期限切れでクローズした議題 */
  closedTopicIds: string[];
  /** 期限切れだが、クローズに失敗した議題（次の定期実行でもう一度試す） */
  closeFailedTopicIds: string[];
  /** 作成中のまま進まなくなったため、失敗にしたバージョン */
  staleVersionIds: string[];
  /** これからレポートを作る（作り直す）議題 */
  reportTopicIds: string[];
};

/**
 * 定期実行（cron から内部 API）の下準備。レポートの作成そのものは runScheduledTopicReports で行う
 *
 * 1. 期限切れの議題をクローズする（設計思想 2-10）。1件で失敗しても、残りの議題は続ける
 * 2. 作成中のまま進まなくなった（サーバーの再起動などで止まった）バージョンを失敗にする
 * 3. レポートを作る必要がある議題を洗い出す（DB の関数 list_interview_topics_awaiting_report）。
 *    期限切れでクローズした議題に加えて、手動クローズの直後に作り損ねた議題と、自動の再実行が途中で止まった議題を拾い直す。
 *    完了した回答が0件の議題（「回答なし」）と、自動で試す回数を使い切った議題は入れない
 *
 * 続けて2回呼んでも、クローズは1回だけ、レポートの作成も議題ごとに1つだけになる
 * （クローズは状態を条件に書き込み、バージョンは DB の部分ユニークインデックスが1つに限る）。
 */
export async function prepareScheduledTopicReports(
  now: Date,
  deps: Pick<TopicReportDeps, "invalidateWebCache"> = {}
): Promise<ScheduledTopicReportsPlan> {
  const closedTopicIds: string[] = [];
  const closeFailedTopicIds: string[] = [];
  const record = buildTopicExpiredCloseRecord(now);
  try {
    for (const topic of await findOpenTopicDeadlines()) {
      if (
        !isTopicExpired(
          { status: topic.status, closesAt: topic.closes_at },
          now
        )
      ) {
        continue;
      }
      try {
        if (await closeExpiredTopic(topic.id, record)) {
          closedTopicIds.push(topic.id);
        }
      } catch (error) {
        console.error(
          `[TopicReport] Failed to close expired topic. topic=${topic.id}`,
          error
        );
        closeFailedTopicIds.push(topic.id);
      }
    }
  } finally {
    // 途中で失敗しても、クローズできた議題は来訪者の画面にも反映する
    if (closedTopicIds.length > 0) {
      await (deps.invalidateWebCache ?? invalidatePlazaWebCache)();
    }
  }

  const staleVersionIds: string[] = [];
  const staleBefore = new Date(
    now.getTime() - TOPIC_ANALYSIS_STALE_MINUTES * 60 * 1000
  ).toISOString();
  for (const version of await findActiveTopicVersions()) {
    if (!isTopicAnalysisVersionStale(version, now)) {
      continue;
    }
    if (
      await failStaleVersion(
        version.id,
        staleBefore,
        TOPIC_ANALYSIS_STALE_MESSAGE
      )
    ) {
      staleVersionIds.push(version.id);
    }
  }

  const reportTopicIds = await findTopicIdsAwaitingReport(
    TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS
  );

  return {
    closedTopicIds,
    closeFailedTopicIds,
    staleVersionIds,
    reportTopicIds,
  };
}

/**
 * 洗い出した議題のレポートを、1つずつ順に作る
 *
 * 同時に走らせると、VPS のメモリと OpenAI のレート制限を圧迫するので並べない。
 * 1つの議題で例外が出ても、残りの議題は続ける。
 */
export async function runScheduledTopicReports(
  topicIds: readonly string[],
  deps: TopicReportDeps = {}
): Promise<void> {
  for (const topicId of topicIds) {
    try {
      const result = await runTopicReport(topicId, deps);
      console.log(
        `[TopicReport] Scheduled report: topic=${topicId} status=${result.status}`
      );
    } catch (error) {
      console.error(
        `[TopicReport] Scheduled report failed. topic=${topicId}`,
        error
      );
    }
  }
}
