import "server-only";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { TopicStatusBadge } from "../../client/components/topic-status-badge";
import type { PlazaTopic } from "../../shared/types/plaza-topic";
import { formatTopicAuthor } from "../../shared/utils/format-topic-author";

/**
 * 議題の回答の一覧・詳細の見出し
 *
 * 議題が出る画面には作成者を必ず出す（設計思想 2-2）。
 */
export function TopicResponsesHeader({
  topic,
  heading,
  back,
}: {
  topic: PlazaTopic;
  heading: string;
  back: { href: string; label: string };
}) {
  return (
    <>
      <div className="mb-6">
        <Link
          href={back.href}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {back.label}
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{heading}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TopicStatusBadge
            status={topic.status}
            withdrawn={topic.withdrawnAt !== null}
          />
          <p className="min-w-0 break-words text-gray-600">
            議題「{topic.title}」
          </p>
        </div>
        <p className="mt-1 text-sm text-gray-600">
          作成者: {formatTopicAuthor(topic.author)}
        </p>
      </div>

      {topic.withdrawnAt ? (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          この議題は取り下げ済みです。回答は運営者だけが読めます。
        </p>
      ) : (
        <p className="mb-6 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          回答（会話ログを含む）は、管理画面にログインできる議員・出馬者・運営者が読めます。来訪者には公開されません。
        </p>
      )}
    </>
  );
}
