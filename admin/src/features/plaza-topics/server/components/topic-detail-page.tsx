import "server-only";
import { ArrowLeft, MessageCircle, MessagesSquare, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { responseListPath } from "@/features/interview-reports/shared/utils/response-paths";
import { formatJstDateTime } from "@/lib/utils/format-jst-date-time";
import { CloseTopicButton } from "../../client/components/close-topic-button";
import { DeleteTopicButton } from "../../client/components/delete-topic-button";
import { OpenTopicButton } from "../../client/components/open-topic-button";
import { TopicMarkdown } from "../../client/components/topic-markdown";
import { TopicStatusBadge } from "../../client/components/topic-status-badge";
import { WithdrawTopicButton } from "../../client/components/withdraw-topic-button";
import type { PlazaTopic } from "../../shared/types/plaza-topic";
import { buildTopicDateRows } from "../../shared/utils/build-topic-date-rows";
import { describeTopicInterviewConfig } from "../../shared/utils/describe-topic-interview-config";
import { formatTopicAuthor } from "../../shared/utils/format-topic-author";
import { validateTopicInterviewConfigEdit } from "../../shared/utils/topic-interview-config";
import {
  TOPIC_AUTO_CLOSE_DAYS,
  type TopicOpenContext,
  validateTopicClose,
  validateTopicOpen,
} from "../../shared/utils/topic-lifecycle";
import {
  canDeleteTopic,
  canEditTopic,
  canRetryTopicReport,
  isOwnTopic,
  type TopicActor,
  validateTopicAuthor,
} from "../../shared/utils/topic-permissions";
import { validateTopicWithdrawal } from "../../shared/utils/topic-withdrawal";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { loadTopicInterviewConfigSummary } from "../loaders/load-topic-interview-config-summary";
import { loadHasOpenTopic } from "../loaders/load-topic-open-context";
import { loadTopicReport } from "../loaders/load-topic-report";
import { loadTopicResponsesCount } from "../loaders/load-topic-responses";
import { TopicReportSection } from "./topic-report-section";

/** 議題の詳細。見てはいけない議題（ほかの人の下書き）は、無い議題と同じく 404 にする */
export async function TopicDetailPage({
  actor,
  topicId,
}: {
  actor: TopicActor;
  topicId: string;
}) {
  const topic = await loadViewableTopic(actor, topicId);
  if (!topic) {
    notFound();
  }

  const [interviewConfig, responsesCount, report] = await Promise.all([
    loadTopicInterviewConfigSummary(topic.id),
    loadTopicResponsesCount(actor, topic),
    loadTopicReport(actor, topic),
  ]);
  const responseState = {
    hasResponses: interviewConfig?.hasResponses ?? false,
  };
  // 編集・削除・設定の画面と Server Action でも同じ判定をする。ここは導線を出すかどうかだけ
  const canEdit = canEditTopic(actor, topic, responseState);
  const canEditInterviewConfig =
    validateTopicInterviewConfigEdit(actor, topic, responseState) === null;
  const canDelete = canDeleteTopic(actor, topic, responseState);
  const isOwnDraft = topic.status === "draft" && isOwnTopic(actor, topic);
  // 作成者として操作できる人（自分の議題で、議員・出馬者）にだけ、オープン・クローズを出す
  const isAuthor = validateTopicAuthor(actor, topic, "操作") === null;
  const isLockedByResponses =
    isAuthor && topic.status === "open" && responseState.hasResponses;
  const openContext: TopicOpenContext | null =
    isAuthor && topic.status === "draft"
      ? { hasOpenTopic: await loadHasOpenTopic(actor.id), interviewConfig }
      : null;

  return (
    <div className="container mx-auto py-8">
      <div className="mb-6">
        <Link
          href="/plaza-topics"
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          議題一覧に戻る
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <TopicStatusBadge
              status={topic.status}
              withdrawn={topic.withdrawnAt !== null}
            />
          </div>
          <h1 className="mt-2 break-words text-2xl font-bold text-gray-900">
            {topic.title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            作成者: {formatTopicAuthor(topic.author)}
          </p>
        </div>
        {(canEdit || canDelete) && (
          <div className="flex shrink-0 items-center gap-2">
            {canEdit && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/plaza-topics/${topic.id}/edit`}>
                  <Pencil className="h-4 w-4" />
                  編集
                </Link>
              </Button>
            )}
            {canDelete && (
              <DeleteTopicButton
                topicId={topic.id}
                title={topic.title}
                isPublished={topic.status !== "draft"}
              />
            )}
          </div>
        )}
      </div>

      {isOwnDraft && (
        <p className="mb-6 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          この議題は下書きです。ほかの議員・出馬者や来訪者には見えません（運営者は閲覧できます）。
        </p>
      )}

      {isLockedByResponses && (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          回答が始まったため、議題とインタビュー設定は編集も削除もできません。
        </p>
      )}

      {topic.withdrawnAt && (
        <TopicWithdrawnNotice
          withdrawnAt={topic.withdrawnAt}
          reason={topic.withdrawnReason}
        />
      )}

      {isAuthor && (
        <TopicLifecycleSection
          actor={actor}
          topic={topic}
          openContext={openContext}
        />
      )}

      {validateTopicWithdrawal(actor, topic) === null &&
        topic.status !== "draft" && (
          <TopicWithdrawalSection topic={topic} status={topic.status} />
        )}

      <dl className="mb-6 grid grid-cols-1 gap-x-6 gap-y-2 rounded-lg border bg-white p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {buildTopicDateRows(topic).map((row) => (
          <div key={row.label} className="flex gap-2">
            <dt className="text-gray-500">{row.label}</dt>
            <dd className="text-gray-900">
              <time dateTime={row.dateTime}>{row.value}</time>
            </dd>
          </div>
        ))}
      </dl>

      {report && (
        <TopicReportSection
          topicId={topic.id}
          title={topic.title}
          view={report}
          canRetry={canRetryTopicReport(actor.role)}
        />
      )}

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-gray-900">インタビュー設定</h2>
          <p className="mt-1 text-sm text-gray-600">
            {describeTopicInterviewConfig(interviewConfig)}
          </p>
        </div>
        {canEditInterviewConfig && (
          <Button asChild variant="outline" size="sm">
            <Link href={`/plaza-topics/${topic.id}/interview`}>
              <MessagesSquare className="h-4 w-4" />
              {interviewConfig
                ? "インタビュー設定を編集"
                : "インタビュー設定を作る"}
            </Link>
          </Button>
        )}
      </section>

      {responsesCount !== null && (
        <TopicResponsesSection
          topicId={topic.id}
          count={responsesCount}
          withdrawn={topic.withdrawnAt !== null}
        />
      )}

      <section
        aria-label="本文"
        className="rounded-lg border bg-white p-4 sm:p-6"
      >
        {topic.bodyMd.trim() ? (
          <TopicMarkdown markdown={topic.bodyMd} />
        ) : (
          <p className="text-sm text-gray-500">本文はまだありません。</p>
        )}
      </section>
    </div>
  );
}

/**
 * 取り下げた議題であることの表示（P11）
 *
 * 議題を見られる人（作成者・ほかの議員と出馬者・運営者）すべてに、取り下げた日時と理由を出す。
 * 運営者が何をしたかを、作成者にも見えるようにする（設計思想 1-3）。
 */
function TopicWithdrawnNotice({
  withdrawnAt,
  reason,
}: {
  withdrawnAt: string;
  reason: string | null;
}) {
  return (
    <section
      aria-label="取り下げ"
      className="mb-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900"
    >
      <p className="font-semibold">
        この議題は、運営者が
        <time dateTime={withdrawnAt}>{formatJstDateTime(withdrawnAt)}</time>
        に取り下げました。
      </p>
      <p className="mt-1">
        来訪者の画面には、議題もレポートも表示されません。回答とレポートは運営者だけが読めます。取り下げは取り消せません。
      </p>
      {reason && (
        <p className="mt-2 whitespace-pre-wrap break-words">
          取り下げの理由: {reason}
        </p>
      )}
    </section>
  );
}

/**
 * 取り下げの操作（運営者だけに出す。P11）
 *
 * ボタンを出すかどうかだけを決める。取り下げられるかどうかは Server Action でもう一度確かめる。
 */
function TopicWithdrawalSection({
  topic,
  status,
}: {
  topic: PlazaTopic;
  status: "open" | "closed";
}) {
  return (
    <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
      <div className="min-w-0">
        <h2 className="font-semibold text-gray-900">取り下げ（運営者）</h2>
        <p className="mt-1 text-sm text-gray-600">
          問題のある議題を、レポートごと来訪者の画面から取り下げます。理由の入力が必要です。取り下げは取り消せません。
          {status === "open" &&
            "オープン中の議題は、同時にクローズします（レポートは作成しません）。"}
        </p>
      </div>
      <WithdrawTopicButton
        topicId={topic.id}
        title={topic.title}
        status={status}
      />
    </section>
  );
}

/**
 * 回答の閲覧への導線（K1）
 *
 * 回答を読める人（下書きを除き全ロール。取り下げた議題は運営者だけ）に出す。読めるかどうかは回答の画面の loader でも確かめる。
 */
function TopicResponsesSection({
  topicId,
  count,
  withdrawn,
}: {
  topicId: string;
  count: number;
  withdrawn: boolean;
}) {
  return (
    <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
      <div className="min-w-0">
        <h2 className="font-semibold text-gray-900">回答</h2>
        <p className="mt-1 text-sm text-gray-600">
          {count > 0
            ? `${count} 件のインタビューがあります（途中のものを含む）。`
            : "まだ回答はありません。"}
          {withdrawn
            ? "取り下げた議題なので、回答は運営者だけが読めます（来訪者には公開されません）。"
            : "回答は議員・出馬者・運営者の全員が読めます（来訪者には公開されません）。"}
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href={responseListPath({ kind: "topic", id: topicId })}>
          <MessageCircle className="h-4 w-4" />
          回答を見る
        </Link>
      </Button>
    </section>
  );
}

/**
 * オープン・クローズの操作（作成者だけに出す）
 *
 * ボタンを出すかどうかだけを決める。押せるかどうかは Server Action でもう一度確かめる。
 * クローズ済みの議題には操作を出さない（再オープンの経路は作らない。設計思想 2-6）。
 */
function TopicLifecycleSection({
  actor,
  topic,
  openContext,
}: {
  actor: TopicActor;
  topic: PlazaTopic;
  openContext: TopicOpenContext | null;
}) {
  if (topic.status === "draft" && openContext) {
    const openDenied = validateTopicOpen(actor, topic, openContext);
    return (
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-gray-900">オープン</h2>
          <p className="mt-1 text-sm text-gray-600">
            オープンすると来訪者に公開され、回答の受付が始まります。
            {TOPIC_AUTO_CLOSE_DAYS}
            日たつと自動でクローズします。
          </p>
          {openDenied && (
            <p className="mt-1 text-sm text-amber-800">{openDenied}</p>
          )}
        </div>
        <OpenTopicButton
          topicId={topic.id}
          title={topic.title}
          disabled={openDenied !== null}
        />
      </section>
    );
  }

  if (topic.status === "open" && validateTopicClose(actor, topic) === null) {
    return (
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-gray-900">クローズ</h2>
          <p className="mt-1 text-sm text-gray-600">
            {topic.closesAt
              ? `${formatJstDateTime(topic.closesAt)} に自動でクローズします。`
              : ""}
            それより前に回答の受付を終えるときは、クローズしてください。
          </p>
        </div>
        <CloseTopicButton topicId={topic.id} title={topic.title} />
      </section>
    );
  }

  return null;
}
