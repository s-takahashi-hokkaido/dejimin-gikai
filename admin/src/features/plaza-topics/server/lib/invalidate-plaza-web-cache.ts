import "server-only";
import {
  invalidateWebCache,
  WEB_CACHE_TAGS,
} from "@/lib/utils/cache-invalidation";
import type { TopicStatus } from "../../shared/types/plaza-topic";

/**
 * 来訪者画面（web）の広場のキャッシュを更新する
 *
 * 来訪者に見えるのはオープン中とクローズ済みの議題だけなので、下書きの変更では呼ばなくてよい。
 * 失敗しても操作は止めない（invalidateWebCache は例外を投げない）。
 */
export async function invalidatePlazaWebCache(): Promise<void> {
  await invalidateWebCache([WEB_CACHE_TAGS.PLAZA_TOPICS]);
}

/** 変更した議題が来訪者に見えている状態なら、web のキャッシュを更新する */
export async function invalidatePlazaWebCacheIfPublished(
  status: TopicStatus
): Promise<void> {
  if (status !== "draft") {
    await invalidatePlazaWebCache();
  }
}
