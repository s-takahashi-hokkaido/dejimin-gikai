import type { Metadata } from "next";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaTopicDetail } from "../types/plaza-topic";
import { formatPlazaTopicAuthor } from "./format-plaza-topic-author";

/**
 * 議題詳細のメタデータ（タイトル・説明・canonical）
 *
 * 説明には作成者を必ず入れる。共有されたリンクの先でも、誰の問いかが分かるようにする（設計思想 2-2）。
 * 本文の Markdown は説明に使わない（記法を取り除くと文が崩れることがあるため）。
 *
 * @param siteName サイト名（`siteConfig.siteName`）
 */
export function buildPlazaTopicMetadata(
  topic: PlazaTopicDetail | null,
  siteName: string
): Metadata {
  if (!topic) {
    return { title: `議題が見つかりません | ${siteName}` };
  }

  const author = formatPlazaTopicAuthor(topic.author);
  const description =
    topic.status === "open"
      ? `${author}が出した問いです。AIインタビューで答えられます。`
      : `${author}が出した問いです。受付は終了しました。`;
  const title = `${topic.title} | AIインタビュー広場 | ${siteName}`;

  return {
    title,
    description,
    alternates: {
      canonical: getSubjectDetailLink({ kind: "topic", id: topic.id }),
    },
    openGraph: { title, description, type: "article" },
  };
}
