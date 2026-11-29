import "server-only";
import type { PlazaTopicPage } from "../../shared/types/plaza-topic";
import { toPlazaTopicListItem } from "../../shared/utils/build-plaza-topic-page";
import { fetchPlazaPage } from "../../shared/utils/fetch-plaza-page";
import { PLAZA_TOPICS_PER_PAGE } from "../../shared/utils/plaza-list-params";
import type { PlazaSeed } from "../../shared/utils/plaza-seed";
import { findOpenPlazaTopics } from "../repositories/plaza-topic-repository";

/**
 * 広場トップの一覧を1ページ分読む
 *
 * キャッシュはしない。seed は訪問ごとに違うので、載せても当たらずにキャッシュが膨らむだけになる。
 * オープン中の議題は1人1つなので件数は多くなく、毎回 DB に聞いても重くない。
 *
 * 範囲外のページ（閲覧中に議題がクローズされた・URL を書き換えた）は、最後のページに丸める（fetchPlazaPage）。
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
  return fetchPlazaPage({
    fetchRows: (limit, offset) =>
      findOpenPlazaTopics({
        seed: seed.value,
        openedBefore: seed.issuedAt,
        keyword: query,
        limit,
        offset,
      }),
    toItem: toPlazaTopicListItem,
    page,
    perPage,
  });
}
