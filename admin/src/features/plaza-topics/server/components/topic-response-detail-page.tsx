import "server-only";
import { notFound } from "next/navigation";
import { SessionDetail } from "@/features/interview-reports/server/components/session-detail";
import { canChangeReportVisibility } from "@/features/interview-reports/shared/utils/report-visibility-permission";
import { responseListPath } from "@/features/interview-reports/shared/utils/response-paths";
import type { TopicActor } from "../../shared/utils/topic-permissions";
import { loadTopicResponseDetail } from "../loaders/load-topic-responses";
import { TopicResponsesHeader } from "./topic-responses-header";

/**
 * 議題の回答1件の詳細（会話ログと個別レポートを含む。K1）
 *
 * 個別レポートの公開可否の切り替えは運営者だけに出す。議題の作成者にも出さない（不利な回答を隠せないように）。
 */
export async function TopicResponseDetailPage({
  actor,
  topicId,
  sessionId,
}: {
  actor: TopicActor;
  topicId: string;
  sessionId: string;
}) {
  const data = await loadTopicResponseDetail(actor, topicId, sessionId);
  if (!data) {
    notFound();
  }
  const { topic, subject, session } = data;

  return (
    <div className="container mx-auto py-8">
      <TopicResponsesHeader
        topic={topic}
        heading="回答の詳細"
        back={{ href: responseListPath(subject), label: "回答の一覧に戻る" }}
      />
      <SessionDetail
        session={session}
        subject={subject}
        canChangeVisibility={canChangeReportVisibility(actor.role)}
      />
    </div>
  );
}
