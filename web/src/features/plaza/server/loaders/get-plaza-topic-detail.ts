import "server-only";
import { parseSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import { toPlazaTopicDetail } from "../../shared/utils/build-plaza-topic-detail";
import { findPublishedPlazaTopicById } from "../repositories/plaza-topic-repository";

/**
 * 議題詳細（/plaza/[topicId]）に出す議題を読む。来訪者に見せない議題・無い議題なら null
 *
 * URL の ID が UUID の形でなければ、DB に聞かずに null にする。
 */
export async function getPlazaTopicDetail(
  topicId: string
): Promise<PlazaTopicDetail | null> {
  const ref = parseSubjectRef({ kind: "topic", id: topicId });
  if (!ref) return null;
  return getCachedPlazaTopicDetail(ref.id);
}

/**
 * `plaza-topics` タグでキャッシュする
 *
 * 管理画面のオープン・クローズ・オープン中の編集と削除で、タグごと更新される（admin の invalidatePlazaWebCache）。
 * 来訪者に見せない議題の null もキャッシュに載るが、オープンしたときにタグが更新されるので、出なくなることはない。
 */
const getCachedPlazaTopicDetail = unstable_cache(
  async (id: string): Promise<PlazaTopicDetail | null> => {
    const row = await findPublishedPlazaTopicById(id);
    return row ? toPlazaTopicDetail(row) : null;
  },
  ["plaza-topic-detail"],
  {
    revalidate: 600, // 10分（議案詳細と同じ）
    tags: [CACHE_TAGS.PLAZA_TOPICS],
  }
);
