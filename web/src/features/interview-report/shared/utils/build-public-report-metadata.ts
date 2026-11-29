import type { Metadata } from "next";
import type { PlazaTopicAuthor } from "@/features/plaza/shared/types/plaza-topic";
import { formatPlazaTopicAuthor } from "@/features/plaza/shared/utils/format-plaza-topic-author";

/** メタデータに使う、公開レポートの情報 */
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

/**
 * 公開レポート（/report/[reportId]）のメタデータ
 *
 * 議題（AIインタビュー広場）のレポートでは、共有されたときにも誰の問いへの回答かが分かるように、
 * 説明の先頭に議題の作成者を入れる（設計思想 2-2。記名が唯一の歯止め）。賛否は持たないので「意見」にする（D3 §5-1）。
 * 議案のレポートは、これまでと同じ。
 */
export function buildPublicReportMetadata(
  data: PublicReportMetadataInput | null
): Metadata {
  if (!data) {
    return { title: "インタビューレポート" };
  }

  const { subject } = data;
  const subjectTitle =
    subject.title || (subject.kind === "bill" ? "法案" : "議題");

  if (subject.kind === "topic") {
    const askedBy = subject.author
      ? `${formatPlazaTopicAuthor(subject.author)}が出した問い「${subjectTitle}」への回答です。`
      : "";
    return {
      title: `意見 - ${subjectTitle} インタビューレポート`,
      description: `${askedBy}${data.summary || `${subjectTitle}に対するインタビューレポート`}`,
    };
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
