import "server-only";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import type { PlazaTopicReport } from "../../shared/types/plaza-topic-report";
import {
  buildPlazaTopicReport,
  collectReportSessionIds,
  readReportSessionsCount,
} from "../../shared/utils/build-plaza-topic-report";
import {
  countTopicResponsesCompletedBefore,
  findPublicTopicReportIdsBySessionIds,
  findReportTopicsByVersionId,
  findTopicReportVersions,
} from "../repositories/plaza-topic-report-repository";

/**
 * 議題詳細のレポートの欄に出すものを読む（P10）。クローズしていない議題なら null（レポートを出さない）
 *
 * オープン中の議題では DB を読まない（途中経過を出さない。設計思想 2-5）。
 * 議題は getPlazaTopicDetail で読んだもの（来訪者に見せる議題）を渡す。
 */
export async function getPlazaTopicReport(
  topic: Pick<PlazaTopicDetail, "id" | "status" | "closedAt">
): Promise<PlazaTopicReport | null> {
  if (topic.status !== "closed" || !topic.closedAt) return null;
  return getCachedPlazaTopicReport(topic.id, topic.closedAt);
}

/**
 * レポートの中身を DB から読んで組み立てる（キャッシュを通さない。結合テストから呼ぶ）
 *
 * 呼び出す前に、議題がクローズ済みで来訪者に見せる議題であることを確かめておくこと。
 */
export async function loadPlazaTopicReport(
  topicId: string,
  closedAt: string
): Promise<PlazaTopicReport | null> {
  const versions = await findTopicReportVersions(topicId);
  const completed = versions.find((version) => version.status === "completed");

  const [completedTopics, completedResponsesCount] = await Promise.all([
    completed ? findReportTopicsByVersionId(completed.id) : [],
    // 完了したレポートが材料にした数を読めるなら、数え直さない
    completed && readReportSessionsCount(completed.sessions_count) !== null
      ? 0
      : countTopicResponsesCompletedBefore(topicId, closedAt),
  ]);
  const publicReportIds = await findPublicTopicReportIdsBySessionIds(
    topicId,
    collectReportSessionIds(completedTopics)
  );

  return buildPlazaTopicReport({
    topicStatus: "closed",
    versions,
    completedResponsesCount,
    completedTopics,
    publicReportIds,
  });
}

/**
 * `plaza-topics` タグでキャッシュする（議題詳細と同じ10分）
 *
 * admin でレポートの分析が終わったとき（完了・失敗とも）・クローズ・期限切れのクローズ（P9）と、
 * 運営者が議題の個別レポートの公開を切り替えたとき（引用のリンクが変わる。update-report-visibility.ts）に、タグごと更新される。
 */
const getCachedPlazaTopicReport = unstable_cache(
  loadPlazaTopicReport,
  ["plaza-topic-report"],
  {
    revalidate: 600,
    tags: [CACHE_TAGS.PLAZA_TOPICS],
  }
);
