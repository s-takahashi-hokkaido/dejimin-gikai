import "server-only";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/layouts/container";
import { parseMarkdown } from "@/lib/markdown";
import { MARKDOWN_CONTENT_CLASS_NAME } from "@/lib/markdown/markdown-content-class-name";
import { PlazaTopicStartButton } from "../../client/components/plaza-topic-start-button";
import { plazaTopicAcceptsResponses } from "../../shared/utils/build-plaza-topic-detail";
import { PLAZA_PATH } from "../../shared/utils/plaza-list-params";
import { getPlazaTopicDetail } from "../loaders/get-plaza-topic-detail";
import { getPlazaTopicReport } from "../loaders/get-plaza-topic-report";
import { PlazaTopicDetailHeader } from "./plaza-topic-detail-header";
import { PlazaTopicReportSection } from "./plaza-topic-report-section";
import { PlazaTopicShareButtons } from "./plaza-topic-share-buttons";

/**
 * 議題詳細（/plaza/[topicId]。機能設計 §4-2・§4-5）
 *
 * - タイトル・作成者・受付の日付・本文と、オープン中ならインタビューの開始ボタンを出す
 * - 本文は議案詳細と同じ parseMarkdown と同じ見た目で出す。議案専用の要素は差し込まない
 * - クローズ済みなら開始ボタンを出さず、本文の下にレポートを出す（P10）
 * - 最後に、議案詳細と同じ「共有する」「問題を報告する」を出す（問題の報告は、運営者による取り下げ（P11）の窓口）
 * - 下書き・取り下げ済み・無い議題は 404
 */
export async function PlazaTopicDetailPage({ topicId }: { topicId: string }) {
  const topic = await getPlazaTopicDetail(topicId);
  if (!topic) {
    notFound();
  }

  const body = await parseMarkdown(topic.bodyMd, {
    injectBillElements: false,
  });
  const acceptsResponses = plazaTopicAcceptsResponses(topic);
  // オープン中の議題では、レポートの DB を読まない（途中経過を出さない。設計思想 2-5）
  const report = acceptsResponses ? null : await getPlazaTopicReport(topic);

  return (
    <Container className="pt-24 pb-8 md:pt-8">
      <Link
        href={PLAZA_PATH}
        className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-mirai-text-secondary hover:opacity-80"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        AIインタビュー広場
      </Link>

      <PlazaTopicDetailHeader topic={topic} />

      <div className={MARKDOWN_CONTENT_CLASS_NAME}>{body}</div>

      {acceptsResponses && <InterviewInvitation topicId={topic.id} />}
      {report && <PlazaTopicReportSection topic={topic} report={report} />}

      <div className="my-8">
        <PlazaTopicShareButtons topic={topic} />
      </div>
    </Container>
  );
}

/** 本文を読み終えたところに置く、インタビューへの案内 */
function InterviewInvitation({ topicId }: { topicId: string }) {
  return (
    <section
      aria-labelledby="plaza-topic-invitation-heading"
      className="my-8 flex flex-col gap-3 rounded-2xl border border-black bg-white px-4 py-8 md:px-6"
    >
      <h2 id="plaza-topic-invitation-heading" className="text-xl font-bold">
        この問いに答える
      </h2>
      <p className="text-sm leading-relaxed text-mirai-text-secondary">
        AIがあなたの考えを聞き取ります。受付が終わると、回答をまとめたレポートがこのページに公開されます。
      </p>
      <div className="pt-1">
        <PlazaTopicStartButton topicId={topicId} />
      </div>
    </section>
  );
}
