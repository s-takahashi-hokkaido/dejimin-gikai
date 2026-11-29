import "server-only";

import { TOPIC_SUMMARY_HEADINGS } from "@dejimin-gikai/shared/topic-report";
import Link from "next/link";
import type { ReactNode } from "react";
import { parseMarkdown } from "@/lib/markdown";
import { MARKDOWN_CONTENT_CLASS_NAME } from "@/lib/markdown/markdown-content-class-name";
import type {
  PlazaReportOpinion,
  PlazaReportTopic,
  PlazaTopicReport,
} from "../../shared/types/plaza-topic-report";
import { publicReportPath } from "../../shared/utils/build-plaza-topic-report";

type ReportContent = NonNullable<PlazaTopicReport["content"]>;

type TocEntry = { id: string; label: string };

/** 見出しのアンカー。論点の名前は自由な文字列なので、番号で振る */
const ANCHORS = {
  overview: "report-overview",
  agreements: "report-agreements",
  disagreements: "report-disagreements",
  summary: "report-summary",
  topics: "report-topics",
  topic: (index: number) => `report-topic-${index + 1}`,
} as const;

/**
 * 完了したレポートの本文（全体サマリと論点ごとの意見）
 *
 * 全体サマリは「全体像」「立場を越えて一致している点」「割れている点とその理由」の3つに分けて見出しを立てる
 * （2節がレポートの主役。設計思想 2-8）。分けられない形なら、全体サマリとしてそのまま出す。
 * Markdown は議題の本文と同じ parseMarkdown（サニタイズ済み）で、同じ見た目で出す。
 */
export async function PlazaTopicReportBody({
  content,
}: {
  content: ReportContent;
}) {
  const { summary, topics } = content;
  const summaryBlocks =
    summary?.kind === "sections"
      ? [
          { id: ANCHORS.overview, label: "全体像", markdown: summary.overview },
          {
            id: ANCHORS.agreements,
            label: TOPIC_SUMMARY_HEADINGS.agreements,
            markdown: summary.agreements,
          },
          {
            id: ANCHORS.disagreements,
            label: TOPIC_SUMMARY_HEADINGS.disagreements,
            markdown: summary.disagreements,
          },
        ]
      : summary?.kind === "whole"
        ? [
            {
              id: ANCHORS.summary,
              label: "全体サマリ",
              markdown: summary.markdown,
            },
          ]
        : [];

  const toc: TocEntry[] = [
    ...summaryBlocks.map(({ id, label }) => ({ id, label })),
    ...(topics.length > 0
      ? [{ id: ANCHORS.topics, label: "論点ごとの意見" }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-8">
      {toc.length > 1 && (
        <nav
          aria-label="レポートの目次"
          className="rounded-xl bg-mirai-surface-grouped px-4 py-3"
        >
          <p className="mb-2 text-sm font-bold">目次</p>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
            {toc.map((entry) => (
              <li key={entry.id}>
                <a href={`#${entry.id}`} className="underline hover:opacity-70">
                  {entry.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {summaryBlocks.map((block) => (
        <ReportBlock key={block.id} id={block.id} heading={block.label}>
          <Markdown markdown={block.markdown} />
        </ReportBlock>
      ))}

      {topics.length > 0 && (
        <ReportBlock id={ANCHORS.topics} heading="論点ごとの意見">
          <div className="flex flex-col gap-8">
            {topics.map((topic, index) => (
              <ReportTopic
                // 論点の並びはレポートの中で変わらないので、番号を key にする
                key={ANCHORS.topic(index)}
                topic={topic}
                index={index}
              />
            ))}
          </div>
        </ReportBlock>
      )}
    </div>
  );
}

function ReportBlock({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="flex scroll-mt-28 flex-col gap-3"
      id={id}
    >
      <h3
        id={`${id}-heading`}
        className="border-b border-mirai-border pb-2 text-lg font-bold"
      >
        {heading}
      </h3>
      {children}
    </section>
  );
}

async function ReportTopic({
  topic,
  index,
}: {
  topic: PlazaReportTopic;
  index: number;
}) {
  const id = ANCHORS.topic(index);
  return (
    <article
      aria-labelledby={`${id}-heading`}
      className="flex scroll-mt-28 flex-col gap-3"
      id={id}
    >
      <h4 id={`${id}-heading`} className="text-base font-bold">
        論点{index + 1}. {topic.name}
      </h4>
      <Markdown markdown={topic.descriptionMd} />
      {topic.opinions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold text-mirai-text-secondary">
            代表的な意見
          </p>
          <ul className="flex flex-col gap-2">
            {topic.opinions.map((opinion, opinionIndex) => (
              // 題が同じ意見もありうるので、並び順の番号を key にする（並びはレポートの中で変わらない）
              <li key={`${id}-opinion-${opinionIndex + 1}`}>
                <OpinionQuote opinion={opinion} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

/** 代表的な意見（AI が要約した意見）。個別レポートを公開していれば、そのページへのリンクを添える */
function OpinionQuote({ opinion }: { opinion: PlazaReportOpinion }) {
  const label = opinion.refId !== null ? `インタビュー#${opinion.refId}` : null;

  return (
    <blockquote className="flex flex-col gap-1 border-l-4 border-mirai-border py-1 pl-4">
      <p className="text-sm font-bold">{opinion.title}</p>
      <p className="text-sm leading-relaxed text-mirai-text-secondary">
        {opinion.content}
      </p>
      {opinion.reportId ? (
        <Link
          href={publicReportPath(opinion.reportId)}
          className="w-fit text-xs underline hover:opacity-70"
        >
          {label ?? "この回答のレポート"}を読む
        </Link>
      ) : (
        label && <p className="text-xs text-mirai-text-muted">{label}</p>
      )}
    </blockquote>
  );
}

async function Markdown({ markdown }: { markdown: string }) {
  const body = await parseMarkdown(markdown, { injectBillElements: false });
  return <div className={MARKDOWN_CONTENT_CLASS_NAME}>{body}</div>;
}
