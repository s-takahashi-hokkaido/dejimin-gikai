import "server-only";
import { createAdminClient } from "@dejimin-gikai/supabase";
import type {
  PlazaSitemapTopicRow,
  PlazaTopicDetailRow,
  PlazaTopicListRow,
} from "../../shared/types/plaza-topic";
import { PLAZA_VISIBLE_TOPIC_STATUSES } from "../../shared/utils/build-plaza-topic-detail";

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

/**
 * 来訪者に見せる議題（オープン中・クローズ済みで、取り下げていない）を1件引く。無ければ null
 *
 * 下書きと取り下げ済みの議題は、本文を DB から持ち出さないように、ここで除く。
 *
 * @param id 議題の ID。UUID の形であること（呼び出し側で確かめる。uuid 列に別の形を渡すと DB がエラーを返す）
 */
export async function findPublishedPlazaTopicById(
  id: string
): Promise<PlazaTopicDetailRow | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_topics")
    .select(
      "id, title, body_md, status, opened_at, closes_at, closed_at, author_display_name, author_role, author_faction_name, withdrawn_at"
    )
    .eq("id", id)
    .in("status", PLAZA_VISIBLE_TOPIC_STATUSES)
    .is("withdrawn_at", null)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch plaza topic: ${error.message}`);
  }
  return data;
}

/** サイトマップのために1回に読む行数（PostgREST の既定の max-rows 以下にする） */
const SITEMAP_PAGE_SIZE = 500;

/**
 * サイトマップに載せる議題（オープン中・クローズ済みで、取り下げていない）を、すべて引く
 *
 * 本文は読まない。作成者の写しが無い議題などを除く判定は、呼び出し側（`isPlazaSitemapTopic`）でも行う。
 * クローズ済みの議題は増え続けるので、ID の順に、前のページの最後の ID より後ろを読む（キーセット）。
 * 位置（offset）で読むと、読んでいる間にオープン・取り下げがあると行がずれて、重複や抜けが出るため。空のページで終える。
 *
 * @param options.pageSize 1回に読む行数（結合テストで小さくして、ページをまたぐ読み方を確かめる）
 */
export async function findPlazaTopicsForSitemap({
  pageSize = SITEMAP_PAGE_SIZE,
}: {
  pageSize?: number;
} = {}): Promise<PlazaSitemapTopicRow[]> {
  const supabase = createAdminClient();
  const rows: PlazaSitemapTopicRow[] = [];
  let lastId: string | null = null;

  for (;;) {
    let query = supabase
      .from("interview_topics")
      .select(
        "id, status, opened_at, closes_at, withdrawn_at, author_display_name, updated_at"
      )
      .in("status", PLAZA_VISIBLE_TOPIC_STATUSES)
      .is("withdrawn_at", null)
      .order("id")
      .limit(pageSize);
    if (lastId) {
      query = query.gt("id", lastId);
    }
    const { data, error } = await query;

    if (error) {
      throw new Error(
        `Failed to list plaza topics for sitemap: ${error.message}`
      );
    }
    if (data.length === 0) {
      return rows;
    }
    rows.push(...data);
    lastId = data[data.length - 1].id;
  }
}
