import type { PlazaPage } from "../types/plaza-topic";
import {
  buildPlazaPage,
  plazaPageOffset,
  plazaTotalPages,
} from "./build-plaza-topic-page";

/**
 * 広場の一覧（広場トップ・レポート一覧）を1ページ分読む
 *
 * 範囲外のページ（閲覧中に議題が減った・URL を書き換えた）は、最後のページに丸める。
 * 空のページを出すより、続きが無いことが分かる方がよいため（議案一覧と同じ）。
 *
 * @param fetchRows SQL 関数を、件数と位置を指定して呼ぶ（行には絞り込み後の件数 total_count が入る）
 */
export async function fetchPlazaPage<
  Row extends { total_count: number },
  Item,
>({
  fetchRows,
  toItem,
  page,
  perPage,
}: {
  fetchRows: (limit: number, offset: number) => Promise<readonly Row[]>;
  toItem: (row: Row) => Item | null;
  page: number;
  perPage: number;
}): Promise<PlazaPage<Item>> {
  const rows = await fetchRows(perPage, plazaPageOffset(page, perPage));
  if (rows.length > 0 || page <= 1) {
    return buildPlazaPage(rows, page, perPage, toItem);
  }

  // 行が無いので総数が分からない。先頭の1件から総数を読み、最後のページを引き直す
  const [first] = await fetchRows(1, 0);
  if (!first) {
    return buildPlazaPage([], 1, perPage, toItem);
  }
  const lastPage = plazaTotalPages(first.total_count, perPage);
  const lastRows = await fetchRows(perPage, plazaPageOffset(lastPage, perPage));
  return buildPlazaPage(lastRows, lastPage, perPage, toItem);
}
