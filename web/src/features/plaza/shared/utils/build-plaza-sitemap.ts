import type { MetadataRoute } from "next";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaSitemapTopicRow } from "../types/plaza-topic";
import { PLAZA_VISIBLE_TOPIC_STATUSES } from "./build-plaza-topic-detail";

/**
 * サイトマップに載せる議題か
 *
 * 議題詳細（`toPlazaTopicDetail`）で 404 にする議題は載せない。
 * 下書き・取り下げ済み・作成者の写しが無い・オープン日時や締め切りが無い議題（設計思想 2-2、機能設計 §3）。
 */
export function isPlazaSitemapTopic(row: PlazaSitemapTopicRow): boolean {
  return (
    (PLAZA_VISIBLE_TOPIC_STATUSES as readonly string[]).includes(row.status) &&
    row.withdrawn_at === null &&
    Boolean(row.author_display_name?.trim()) &&
    row.opened_at !== null &&
    row.closes_at !== null
  );
}

/**
 * AIインタビュー広場のサイトマップの項目（実装タスク分割 P12）
 *
 * 載せるのは、来訪者に見せる議題の詳細だけ。議題の詳細に出すのは議題の本文と（クローズ後の）レポートで、
 * オープン中の回答の中身は出さない（設計思想 2-5）。インタビューの画面（説明・チャット）と個別レポートは載せない
 * （個別レポートは本人が URL を共有するもの）。
 *
 * 広場トップ（`/plaza`）とレポート一覧（`/plaza/reports`）は載せない。seed が無いと、並び順の seed を載せた URL へ
 * 307 で移す（P5。再読み込みや「戻る」で並び順を変えないため）ので、サイトマップに載せても索引されないうえ、
 * 移った先の canonical がまた移る元の URL を指して、正規の URL が決まらないため。一覧はヘッダーから辿れる。
 *
 * @param baseUrl サイトの URL（末尾の `/` なし）
 */
export function buildPlazaSitemap(
  baseUrl: string,
  rows: readonly PlazaSitemapTopicRow[]
): MetadataRoute.Sitemap {
  return rows.filter(isPlazaSitemapTopic).map((row) => ({
    url: `${baseUrl}${getSubjectDetailLink({ kind: "topic", id: row.id })}`,
    lastModified: new Date(row.updated_at),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));
}
