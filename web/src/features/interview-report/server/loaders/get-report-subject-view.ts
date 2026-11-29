import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { siteConfig } from "@/config/site.config";
import { getBillById } from "@/features/bills/server/loaders/get-bill-by-id";
import { getPlazaTopicDetail } from "@/features/plaza/server/loaders/get-plaza-topic-detail";
import type { PlazaTopicAuthor } from "@/features/plaza/shared/types/plaza-topic";

/** レポートの画面の見出しに出す、インタビューの対象（議案・議題） */
export type ReportSubjectView = {
  ref: InterviewSubjectRef;
  /** 議案は内容のタイトル（無ければ議案名）、議題は問い（タイトル） */
  title: string;
  /** 議案のサムネイル。議題は持たない */
  thumbnailUrl: string | null;
  /** 議題の作成者（オープン時点の写し）。議案は null */
  author: PlazaTopicAuthor | null;
};

/**
 * レポートの画面（完了・会話ログ）の見出しに出す対象を読む。見せられない対象なら null（404 にする）
 *
 * - 議案: 来訪者向けの議案詳細と同じローダー（公開中の議案だけ）。これまでの完了画面と同じ
 * - 議題: 議題詳細と同じローダー（オープン中・クローズ済みで取り下げていないものだけ）。
 *   AIインタビュー広場の機能フラグがオフなら見せない（広場の画面と同じく、公開まで隠す）
 */
export async function getReportSubjectView(
  subject: InterviewSubjectRef
): Promise<ReportSubjectView | null> {
  if (subject.kind === "bill") {
    const bill = await getBillById(subject.id);
    if (!bill) return null;
    return {
      ref: subject,
      title: bill.bill_content?.title || bill.name,
      thumbnailUrl: bill.thumbnail_url,
      author: null,
    };
  }

  if (!siteConfig.features.plaza) return null;
  const topic = await getPlazaTopicDetail(subject.id);
  if (!topic) return null;
  return {
    ref: subject,
    title: topic.title,
    thumbnailUrl: null,
    author: topic.author,
  };
}
