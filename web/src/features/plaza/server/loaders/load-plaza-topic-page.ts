import "server-only";
import type { PlazaTopicPage } from "../../shared/types/plaza-topic";
import {
  buildPlazaTopicPage,
  plazaPageOffset,
  plazaTotalPages,
} from "../../shared/utils/build-plaza-topic-page";
import { PLAZA_TOPICS_PER_PAGE } from "../../shared/utils/plaza-list-params";
import type { PlazaSeed } from "../../shared/utils/plaza-seed";
import { findOpenPlazaTopics } from "../repositories/plaza-topic-repository";

/**
 * 広場トップの一覧を1ページ分読む
 *
 * キャッシュはしない。seed は訪問ごとに違うので、載せても当たらずにキャッシュが膨らむだけになる。
 * オープン中の議題は1人1つなので件数は多くなく、毎回 DB に聞いても重くない。
 *
 * 範囲外のページ（閲覧中に議題がクローズされた・URL を書き換えた）は、最後のページに丸める。
 * 空のページを出すより、続きが無いことが分かる方がよいため（議案一覧と同じ）。
 */
export async function loadPlazaTopicPage({
  seed,
  query,
  page,
  perPage = PLAZA_TOPICS_PER_PAGE,
}: {
  seed: PlazaSeed;
  query: string;
  page: number;
  perPage?: number;
}): Promise<PlazaTopicPage> {
  const fetchRows = (limit: number, offset: number) =>
    findOpenPlazaTopics({
      seed: seed.value,
      openedBefore: seed.issuedAt,
      keyword: query,
      limit,
      offset,
    });

  const rows = await fetchRows(perPage, plazaPageOffset(page, perPage));
  if (rows.length > 0 || page <= 1) {
    return buildPlazaTopicPage(rows, page, perPage);
  }

  // 行が無いので総数が分からない。先頭の1件から総数を読み、最後のページを引き直す
  const [first] = await fetchRows(1, 0);
  if (!first) {
    return buildPlazaTopicPage([], 1, perPage);
  }
  const lastPage = plazaTotalPages(first.total_count, perPage);
  const lastRows = await fetchRows(perPage, plazaPageOffset(lastPage, perPage));
  return buildPlazaTopicPage(lastRows, lastPage, perPage);
}
