import type { MetadataRoute } from "next";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaSitemapTopicRow } from "../types/plaza-topic";
import { PLAZA_VISIBLE_TOPIC_STATUSES } from "./build-plaza-topic-detail";
import { PLAZA_PATH, PLAZA_REPORTS_PATH } from "./plaza-list-params";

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
 * 載せるのは、広場トップ・レポート一覧と、来訪者に見せる議題の詳細だけ。
 * 議題の詳細に出すのは議題の本文と（クローズ後の）レポートで、オープン中の回答の中身は出さない（設計思想 2-5）。
 * インタビューの画面（説明・チャット）と個別レポートは載せない（個別レポートは本人が URL を共有するもの）。
 *
 * 一覧の並び順は訪問ごとのランダムなので、一覧は seed を付けない URL で載せる（canonical と同じ）。
 *
 * @param baseUrl サイトの URL（末尾の `/` なし）
 * @param now 一覧の更新日時に使う時刻
 */
export function buildPlazaSitemap(
  baseUrl: string,
  rows: readonly PlazaSitemapTopicRow[],
  now: Date
): MetadataRoute.Sitemap {
  const topics = rows.filter(isPlazaSitemapTopic).map((row) => ({
    url: `${baseUrl}${getSubjectDetailLink({ kind: "topic", id: row.id })}`,
    lastModified: new Date(row.updated_at),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  return [
    {
      url: `${baseUrl}${PLAZA_PATH}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}${PLAZA_REPORTS_PATH}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
    ...topics,
  ];
}
