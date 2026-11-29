import "server-only";

import { ArrowDown, CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PlazaTopicAuthorLine } from "../../client/components/plaza-topic-author-line";
import { PlazaTopicStartButton } from "../../client/components/plaza-topic-start-button";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import { plazaTopicAcceptsResponses } from "../../shared/utils/build-plaza-topic-detail";
import { PLAZA_TOPIC_REPORT_ANCHOR } from "../../shared/utils/build-plaza-topic-report";
import { formatPlazaTopicSchedule } from "../../shared/utils/format-plaza-topic-schedule";

/**
 * 議題詳細の見出し。状態・タイトル・作成者・受付の日付と、オープン中ならインタビューの開始ボタン、
 * クローズ済みなら本文の下のレポートへのリンク
 *
 * 作成者は必ず出す（機能設計 §2 の決定 12、設計思想 2-2）。
 */
export function PlazaTopicDetailHeader({ topic }: { topic: PlazaTopicDetail }) {
  const acceptsResponses = plazaTopicAcceptsResponses(topic);

  return (
    <header className="mb-8 flex flex-col gap-3 rounded-2xl bg-white px-4 py-6 md:px-6">
      <Badge variant={acceptsResponses ? "default" : "muted"}>
        {acceptsResponses ? "受付中" : "受付終了"}
      </Badge>

      <h1 className="text-2xl font-bold leading-relaxed">{topic.title}</h1>

      <div className="flex flex-col gap-1.5">
        <PlazaTopicAuthorLine author={topic.author} />
        <p className="flex items-center gap-1.5 text-sm font-medium text-mirai-text-muted">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
          {formatPlazaTopicSchedule(topic)}
        </p>
      </div>

      {acceptsResponses ? (
        <div className="pt-1">
          <PlazaTopicStartButton topicId={topic.id} />
        </div>
      ) : (
        <a
          href={`#${PLAZA_TOPIC_REPORT_ANCHOR}`}
          className="inline-flex w-fit items-center gap-1 text-sm font-bold underline hover:opacity-70"
        >
          <ArrowDown className="h-4 w-4" aria-hidden />
          レポートを読む
        </a>
      )}
    </header>
  );
}
