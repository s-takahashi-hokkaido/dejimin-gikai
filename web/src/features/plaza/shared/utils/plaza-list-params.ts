/** 広場トップのパス */
export const PLAZA_PATH = "/plaza";

/** 広場トップの1ページあたりの議題の数 */
export const PLAZA_TOPICS_PER_PAGE = 20;

/**
 * 検索語の長さの上限。これより長い分は切り捨てる
 *
 * 議題のタイトルは100文字まで（管理画面の入力の上限）なので、それより長い語で探す意味は無い。
 */
export const PLAZA_QUERY_MAX_LENGTH = 100;

/** ページ・コンポーネントの間で受け渡す searchParams の形 */
export type PlazaListSearchParams = {
  seed?: string | string[];
  q?: string | string[];
  page?: string | string[];
};

/** 一覧の状態。すべて URL に載せる */
export type PlazaListParams = {
  /** 並び順を決める seed（plaza-seed.ts）。どのリンクにも引き継ぐ */
  seed: string;
  /** 検索語。空文字は検索しない */
  query: string;
  /** 1始まりのページ番号 */
  page: number;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * 検索語を正規化する。前後の空白を除き、長すぎる分は切り捨てる
 *
 * 切り捨ては文字（コードポイント）単位で行い、サロゲートペアを途中で切らない。
 */
export function parsePlazaQuery(raw: string | string[] | undefined): string {
  const trimmed = firstValue(raw)?.trim() ?? "";
  const chars = Array.from(trimmed);
  return chars.length > PLAZA_QUERY_MAX_LENGTH
    ? chars.slice(0, PLAZA_QUERY_MAX_LENGTH).join("").trim()
    : trimmed;
}

/**
 * ページ番号は正の整数だけを受け付ける。「0」「-1」「1.5」「abc」は1ページ目に倒す
 *
 * 件数を超える番号はここでは丸めない（総数は検索のあとで決まる）。
 */
export function parsePlazaPage(raw: string | string[] | undefined): number {
  const value = firstValue(raw);
  if (!value || !/^\d+$/.test(value)) return 1;

  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/**
 * 一覧のリンクを作る
 *
 * seed は必ず載せる（ページ送り・検索で並び順を変えないため）。検索語は空なら、ページ番号は1なら載せない。
 */
export function plazaListHref({ seed, query, page }: PlazaListParams): string {
  const params = new URLSearchParams();
  params.set("seed", seed);
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  return `${PLAZA_PATH}?${params.toString()}`;
}
