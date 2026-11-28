import "server-only";
import { createAdminClient } from "@dejimin-gikai/supabase";
import type { PlazaTopicListRow } from "../../shared/types/plaza-topic";

/**
 * オープン中の議題を、seed で決まるランダムな順に1ページ分引く（SQL 関数 list_open_plaza_topics）
 *
 * 下書き・クローズ済み・取り下げ済みの議題と、seed の発行より後にオープンした議題は含めない。
 * 検索語は、タイトル・本文・作成者名・会派名に文字どおりに部分一致させる（エスケープは SQL 関数で行う）。
 */
export async function findOpenPlazaTopics({
  seed,
  openedBefore,
  keyword,
  limit,
  offset,
}: {
  seed: string;
  openedBefore: Date;
  /** 空文字なら絞り込まない */
  keyword: string;
  limit: number;
  offset: number;
}): Promise<PlazaTopicListRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("list_open_plaza_topics", {
    p_seed: seed,
    p_opened_before: openedBefore.toISOString(),
    p_keyword: keyword || undefined,
    p_limit: limit,
    p_offset: offset,
  });

  if (error) {
    throw new Error(`Failed to list open plaza topics: ${error.message}`);
  }
  return data ?? [];
}
