import type { Metadata } from "next";
import type { PlazaTopicAuthor } from "@/features/plaza/shared/types/plaza-topic";
import { formatPlazaTopicAuthor } from "@/features/plaza/shared/utils/format-plaza-topic-author";

/** メタデータに使う、個別レポートの情報 */
export type PublicReportMetadataInput = {
  subject: {
    kind: "bill" | "topic";
    title: string;
    /** 議題の作成者（オープン時点の写し）。議案は null */
    author: PlazaTopicAuthor | null;
  };
  stance: string | null;
  summary: string | null;
};

/** 共有用のメタデータに入れる、サイトの情報 */
export type ShareSite = {
  /** サイト名（`siteConfig.siteName`） */
  siteName: string;
  /** 共有用の画像の絶対 URL（SNS のクローラーは相対パスを解決しない） */
  ogImageUrl: string;
};

function subjectTitleOf(subject: PublicReportMetadataInput["subject"]): string {
  return subject.title || (subject.kind === "bill" ? "法案" : "議題");
}

/** 「名前（会派）が出した問い「…」への回答」。作成者が無ければ空文字 */
function topicAskedBy(subject: PublicReportMetadataInput["subject"]): string {
  return subject.author
    ? `${formatPlazaTopicAuthor(subject.author)}が出した問い「${subjectTitleOf(subject)}」への回答`
    : "";
}

/**
 * 議題の個別レポートの、共有用のメタデータ
 *
 * openGraph と twitter は、ルートのレイアウトの値に足されるのではなく丸ごと置き換わる。
 * 入れないとルートの値（サイトの既定の説明）がそのまま使われ、共有したカードに作成者が出ないので、
 * 画像とサイト名も含めてここで入れる（議題詳細の buildPlazaTopicMetadata と同じ）。
 */
function topicShareMetadata(
  title: string,
  description: string,
  { siteName, ogImageUrl }: ShareSite
): Metadata {
  return {
    title,
    description,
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
 * 個別レポートの公開ページ（/report/[reportId]）のメタデータ
 *
 * 議題（AIインタビュー広場）のレポートでは、共有されたときにも誰の問いへの回答かが分かるように、
 * 説明の先頭に議題の作成者を入れる（設計思想 2-2。記名が唯一の歯止め）。賛否は持たないので「意見」にする（D3 §5-1）。
 * 議案のレポートは、これまでと同じ。
 */
export function buildPublicReportMetadata(
  data: PublicReportMetadataInput | null,
  site: ShareSite
): Metadata {
  if (!data) {
    return { title: "インタビューレポート" };
  }

  const { subject } = data;
  const subjectTitle = subjectTitleOf(subject);

  if (subject.kind === "topic") {
    const askedBy = topicAskedBy(subject);
    return topicShareMetadata(
      `意見 - ${subjectTitle} インタビューレポート`,
      `${askedBy ? `${askedBy}です。` : ""}${data.summary || `${subjectTitle}に対するインタビューレポート`}`,
      site
    );
  }

  const stanceText =
    data.stance === "for"
      ? "期待"
      : data.stance === "against"
        ? "懸念"
        : "意見";

  return {
    title: `${stanceText} - ${subjectTitle} インタビューレポート`,
    description: data.summary || `${subjectTitle}に対するインタビューレポート`,
  };
}

/** 会話ログ（/report/[reportId]/chat-log）のこれまでのメタデータ。議案と、読めないレポートに使う */
export const CHAT_LOG_DEFAULT_METADATA: Metadata = {
  title: "会話ログ - インタビューレポート",
  description: "AIインタビューの会話ログ",
};

/**
 * 会話ログ（/report/[reportId]/chat-log）のメタデータ
 *
 * 議題の会話ログは、クローズ後に本人と運営者が公開すれば誰でも開ける。共有されたときに誰の問いへの回答かが分かるように、
 * 議題のタイトルと作成者を入れる（設計思想 2-2）。議案と、読めないレポートはこれまでと同じ固定の文面。
 */
export function buildChatLogMetadata(
  subject: PublicReportMetadataInput["subject"] | null,
  site: ShareSite
): Metadata {
  if (!subject || subject.kind !== "topic") {
    return CHAT_LOG_DEFAULT_METADATA;
  }
  const askedBy = topicAskedBy(subject);
  return topicShareMetadata(
    `会話ログ - ${subjectTitleOf(subject)} インタビューレポート`,
    askedBy
      ? `${askedBy}の、AIインタビューの会話ログです。`
      : "AIインタビューの会話ログ",
    site
  );
}
