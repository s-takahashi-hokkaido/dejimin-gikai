import "server-only";
import type { PlazaPage } from "../../shared/types/plaza-topic";
import type { PlazaReportListItem } from "../../shared/types/plaza-topic-report";
import { toPlazaReportListItem } from "../../shared/utils/build-plaza-report-list";
import { fetchPlazaPage } from "../../shared/utils/fetch-plaza-page";
import { PLAZA_TOPICS_PER_PAGE } from "../../shared/utils/plaza-list-params";
import type { PlazaSeed } from "../../shared/utils/plaza-seed";
import { findClosedPlazaTopics } from "../repositories/plaza-topic-report-repository";

/**
 * レポート一覧（/plaza/reports）を1ページ分読む（P10）
 *
 * 広場トップと同じく、seed で決まるランダムな順に並べ、キャッシュはしない（seed は訪問ごとに違う）。
 * seed の発行より後にクローズした議題は含めない（閲覧中にクローズされて、ページの境界がずれないように）。
 * 範囲外のページは、最後のページに丸める（fetchPlazaPage）。
 */
export async function loadPlazaReportPage({
  seed,
  query,
  page,
  perPage = PLAZA_TOPICS_PER_PAGE,
}: {
  seed: PlazaSeed;
  query: string;
  page: number;
  perPage?: number;
}): Promise<PlazaPage<PlazaReportListItem>> {
  return fetchPlazaPage({
    fetchRows: (limit, offset) =>
      findClosedPlazaTopics({
        seed: seed.value,
        closedBefore: seed.issuedAt,
        keyword: query,
        limit,
        offset,
      }),
    toItem: toPlazaReportListItem,
    page,
    perPage,
  });
}
