import type {
  PlazaPage,
  PlazaTopicListItem,
  PlazaTopicListRow,
  PlazaTopicPage,
} from "../types/plaza-topic";
import { plazaTopicAuthorFromSnapshot } from "./format-plaza-topic-author";

/** ページ番号（1始まり）から、SQL 関数に渡す位置（offset）を求める */
export function plazaPageOffset(page: number, perPage: number): number {
  assertPerPage(perPage);
  return (Math.max(1, Math.floor(page)) - 1) * perPage;
}

/** 総数から総ページ数を求める。0件でも1（空の1ページ目を出す） */
export function plazaTotalPages(total: number, perPage: number): number {
  assertPerPage(perPage);
  return Math.max(1, Math.ceil(Math.max(0, total) / perPage));
}

/**
 * SQL 関数の1行を、一覧のカード1枚分にする
 *
 * 作成者の名前が無い行は出さない（null を返す）。議題を出す画面では作成者を必ず出す（設計思想 2-2）。
 * 公開した議題は写しを必ず持つ（CHECK 制約）ので、実際には起きない。
 */
export function toPlazaTopicListItem(
  row: PlazaTopicListRow
): PlazaTopicListItem | null {
  const author = plazaTopicAuthorFromSnapshot(row);
  if (!author) return null;

  return {
    id: row.id,
    title: row.title,
    author,
    closesAt: row.closes_at,
  };
}

/**
 * SQL 関数の結果を一覧の1ページ分にまとめる（広場トップ）
 *
 * @param page 行を取ったページ（範囲外を丸めたあとの番号）
 */
export function buildPlazaTopicPage(
  rows: readonly PlazaTopicListRow[],
  page: number,
  perPage: number
): PlazaTopicPage {
  return buildPlazaPage(rows, page, perPage, toPlazaTopicListItem);
}

/**
 * SQL 関数の結果を一覧の1ページ分にまとめる（広場トップとレポート一覧で共通）
 *
 * 総数は、どの行にも入っている total_count（絞り込み後の件数）から読む。行が無ければ0件。
 * toItem が null を返した行（作成者の写しが無いなど、出さない行）はカードにしない。
 *
 * @param page 行を取ったページ（範囲外を丸めたあとの番号）
 */
export function buildPlazaPage<Row extends { total_count: number }, Item>(
  rows: readonly Row[],
  page: number,
  perPage: number,
  toItem: (row: Row) => Item | null
): PlazaPage<Item> {
  const total = rows[0]?.total_count ?? 0;
  const items = rows.map(toItem).filter((item): item is Item => item !== null);
  const start = plazaPageOffset(page, perPage);

  return {
    items,
    total,
    page: Math.max(1, Math.floor(page)),
    totalPages: plazaTotalPages(total, perPage),
    from: rows.length > 0 ? start + 1 : 0,
    to: start + rows.length,
  };
}

function assertPerPage(perPage: number): void {
  if (!Number.isInteger(perPage) || perPage < 1) {
    throw new RangeError(`perPage must be a positive integer: ${perPage}`);
  }
}
