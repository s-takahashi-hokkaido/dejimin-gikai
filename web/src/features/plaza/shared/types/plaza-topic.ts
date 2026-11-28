/** 議題の作成者のロール（議題を出せるのは議員と候補者だけ。K3） */
export type PlazaTopicAuthorRole = "legislator" | "candidate";

/**
 * 議題の作成者。オープン時点の写し（K7）
 *
 * アカウントの削除・ロール変更・会派の改称の後も、オープンしたときの名前・ロール・会派のまま出す。
 */
export type PlazaTopicAuthor = {
  displayName: string;
  role: PlazaTopicAuthorRole | null;
  /** 会派名。候補者は null */
  factionName: string | null;
};

/** 広場トップの一覧に出す議題（カード1枚分） */
export type PlazaTopicListItem = {
  id: string;
  title: string;
  author: PlazaTopicAuthor;
  /** 締め切り（自動クローズの期限）。ISO 8601。オープン中の議題では必ずある（CHECK 制約） */
  closesAt: string | null;
};

/** 広場トップの一覧の1ページ分 */
export type PlazaTopicPage = {
  items: PlazaTopicListItem[];
  /** 検索で絞り込んだあとの議題の数 */
  total: number;
  /** 範囲外を丸めたあとの現在ページ（1始まり） */
  page: number;
  /** 総ページ数。0件でも1 */
  totalPages: number;
  /** 表示中の先頭が全体の何件目か（1始まり）。0件なら 0 */
  from: number;
  /** 表示中の末尾が全体の何件目か。0件なら 0 */
  to: number;
};

/**
 * SQL 関数 list_open_plaza_topics の1行
 *
 * 生成した型は列をすべて null にならない型にするが、候補者の会派名は null になる。
 * 写しは公開した議題では必ずある（CHECK 制約）が、念のため null として受ける。
 */
export type PlazaTopicListRow = {
  id: string;
  title: string;
  author_display_name: string | null;
  author_role: string | null;
  author_faction_name: string | null;
  closes_at: string | null;
  total_count: number;
};
