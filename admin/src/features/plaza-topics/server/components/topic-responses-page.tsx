import "server-only";
import { notFound } from "next/navigation";
import { SessionList } from "@/features/interview-reports/server/components/session-list";
import type { TopicActor } from "../../shared/utils/topic-permissions";
import { loadTopicResponses } from "../loaders/load-topic-responses";
import { TopicResponsesHeader } from "./topic-responses-header";

/**
 * 議題の回答の一覧（K1）
 *
 * 議員・出馬者・運営者が、ほかの人の議題の回答も読める。回答を読めない議題（ほかの人の下書き、下書き、
 * 取り下げた議題）は、無い議題と同じく 404 にする。
 */
export async function TopicResponsesPage({
  actor,
  topicId,
  page,
}: {
  actor: TopicActor;
  topicId: string;
  page: number;
}) {
  const data = await loadTopicResponses(actor, topicId, page);
  if (!data) {
    notFound();
  }
  const { topic, subject, sessions, totalCount } = data;

  return (
    <div className="container mx-auto py-8">
      <TopicResponsesHeader
        topic={topic}
        heading="回答の一覧"
        back={{ href: `/plaza-topics/${topic.id}`, label: "議題に戻る" }}
      />
      <SessionList
        subject={subject}
        sessions={sessions}
        totalCount={totalCount}
        currentPage={page}
      />
    </div>
  );
}
