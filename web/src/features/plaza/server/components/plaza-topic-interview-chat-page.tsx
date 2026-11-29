import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { notFound } from "next/navigation";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import { InterviewChatClient } from "@/features/interview-session/client/components/interview-chat-client";
import { InterviewSessionErrorView } from "@/features/interview-session/client/components/interview-session-error-view";
import { initializeInterviewChat } from "@/features/interview-session/server/loaders/initialize-interview-chat";
import { resolveInterviewMode } from "@/features/interview-session/shared/utils/resolve-interview-mode";
import { loadPlazaTopicInterview } from "../loaders/load-plaza-topic-interview";
import { PlazaTopicInterviewClosedView } from "./plaza-topic-interview-closed-view";

/**
 * 議題のインタビューのチャット（/plaza/[topicId]/interview/chat。P7）
 *
 * 議案のチャット（/bills/[id]/interview/chat）と同じ InterviewChatClient を使う。違うのは対象の読み方だけ。
 * - 下書き・取り下げ済み・無い議題は 404
 * - クローズ済みなら、セッションを作らずに「受付を終了しました」を出す。途中のセッションも再開させない
 * - モードは loop に固定（D3 §4-1）
 */
export async function PlazaTopicInterviewChatPage({
  topicId,
}: {
  topicId: string;
}) {
  const data = await loadPlazaTopicInterview(topicId);
  if (!data) {
    notFound();
  }

  const { topic, config, access } = data;
  if (access !== "accepting") {
    return <PlazaTopicInterviewClosedView topicId={topic.id} />;
  }

  const subject: InterviewSubjectRef = { kind: "topic", id: topic.id };
  const questions = await getInterviewQuestions(config.id);

  try {
    // 読んでからここまでの間にクローズされた場合は、ここで INTERVIEW_NOT_ACCEPTING になる
    const { session, messages } = await initializeInterviewChat(
      subject,
      config.id
    );

    return (
      <InterviewChatClient
        subject={subject}
        subjectTitle={topic.title}
        sessionId={session.id}
        initialMessages={messages}
        mode={resolveInterviewMode(subject.kind, config.mode)}
        totalQuestions={questions.length}
        estimatedDuration={config.estimated_duration}
        sessionStartedAt={session.started_at}
        hasRated={session.rating != null}
      />
    );
  } catch (error) {
    if (
      error instanceof ChatError &&
      error.code === ChatErrorCode.INTERVIEW_NOT_ACCEPTING
    ) {
      return <PlazaTopicInterviewClosedView topicId={topic.id} />;
    }
    console.error("Failed to initialize topic interview session:", error);
    return <InterviewSessionErrorView subject={subject} />;
  }
}
