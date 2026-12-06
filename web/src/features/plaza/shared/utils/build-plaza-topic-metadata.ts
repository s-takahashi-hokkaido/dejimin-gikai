import type { Metadata } from "next";
import {
  getSubjectDetailLink,
  getSubjectInterviewDisclosureLink,
  getSubjectInterviewLPLink,
} from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaTopicDetail } from "../types/plaza-topic";
import { formatPlazaTopicAuthor } from "./format-plaza-topic-author";

/**
 * 議題詳細のメタデータ（タイトル・説明・canonical）
 *
 * 説明には作成者を必ず入れる。共有されたリンクの先でも、誰の問いかが分かるようにする（設計思想 2-2）。
 * 本文の Markdown は説明に使わない（記法を取り除くと文が崩れることがあるため）。
 *
 * openGraph と twitter は、ルートのレイアウトの値に足されるのではなく丸ごと置き換わるので、
 * 画像とサイト名もここで入れる（入れないと、共有したときに画像が出ず、X ではサイトの既定の文面が出る）。
 *
 * @param site.siteName サイト名（`siteConfig.siteName`）
 * @param site.ogImageUrl 共有用の画像の絶対 URL（SNS のクローラーは相対パスを解決しない）
 */
export function buildPlazaTopicMetadata(
  topic: PlazaTopicDetail | null,
  { siteName, ogImageUrl }: { siteName: string; ogImageUrl: string }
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
    openGraph: {
      title,
      description,
      type: "article",
      siteName,
      images: [{ url: ogImageUrl, alt: `${siteName}のOGPイメージ` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

/**
 * 議題のインタビューの説明ページ（/plaza/[topicId]/interview）のメタデータ
 *
 * 議題詳細と同じく、説明に作成者を入れる。canonical はこのページ。
 */
export function buildPlazaTopicInterviewMetadata(
  topic: PlazaTopicDetail | null,
  site: { siteName: string; ogImageUrl: string }
): Metadata {
  const base = buildPlazaTopicMetadata(topic, site);
  if (!topic) {
    return base;
  }

  const title = `AIインタビュー - ${topic.title} | AIインタビュー広場 | ${site.siteName}`;
  return {
    ...base,
    title,
    alternates: {
      canonical: getSubjectInterviewLPLink({ kind: "topic", id: topic.id }),
    },
    openGraph: { ...base.openGraph, title },
    twitter: { ...base.twitter, title },
  };
}

/**
 * 議題のAIインタビューの情報開示ページ（/plaza/[topicId]/interview/disclosure）のメタデータ
 *
 * 説明に作成者を入れる（誰の問いについての開示かが分かるように。設計思想 2-2）。canonical はこのページ。
 */
export function buildPlazaTopicDisclosureMetadata(
  topic: PlazaTopicDetail | null,
  site: { siteName: string; ogImageUrl: string }
): Metadata {
  const base = buildPlazaTopicMetadata(topic, site);
  if (!topic) {
    return base;
  }

  const title = `AIインタビューに関する情報開示 - ${topic.title} | AIインタビュー広場 | ${site.siteName}`;
  const description = `${formatPlazaTopicAuthor(topic.author)}が出した問いについての、AIインタビューの透明性および技術仕様に関する開示事項です。`;
  return {
    ...base,
    title,
    description,
    alternates: {
      canonical: getSubjectInterviewDisclosureLink({
        kind: "topic",
        id: topic.id,
      }),
    },
    openGraph: { ...base.openGraph, title, description },
    twitter: { ...base.twitter, title, description },
  };
}
