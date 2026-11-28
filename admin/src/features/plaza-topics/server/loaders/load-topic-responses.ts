import "server-only";
import type { InterviewSubjectRef } from "@/features/interview-config/shared/utils/interview-subject-ref";
import { getInterviewSessionDetailOfSubject } from "@/features/interview-reports/server/loaders/get-interview-session-detail";
import {
  getInterviewSessions,
  getInterviewSessionsCount,
} from "@/features/interview-reports/server/loaders/get-interview-sessions";
import type {
  InterviewSessionDetail,
  InterviewSessionWithDetails,
} from "@/features/interview-reports/shared/types";
import type { PlazaTopic } from "../../shared/types/plaza-topic";
import {
  canViewTopicResponses,
  type TopicActor,
} from "../../shared/utils/topic-permissions";
import { loadViewableTopic } from "./load-plaza-topics";

/**
 * 議題の回答の閲覧（K1）
 *
 * 一覧と詳細の中身は、議案の回答の閲覧（interview-reports）をそのまま使う。
 * ここでは先頭で「この人がこの議題の回答を読めるか」を確かめ、読めなければ null を返す（画面は 404 にする）。
 */

export type TopicResponses = {
  topic: PlazaTopic;
  subject: InterviewSubjectRef;
  sessions: InterviewSessionWithDetails[];
  totalCount: number;
};

export type TopicResponseDetail = {
  topic: PlazaTopic;
  subject: InterviewSubjectRef;
  session: InterviewSessionDetail;
};

/**
 * 回答を読める議題を1件読む
 *
 * 無い議題・見てはいけない議題（ほかの人の下書き）・回答を読めない議題（下書き、取り下げた議題）は null。
 */
async function loadTopicWithViewableResponses(
  actor: TopicActor,
  topicId: unknown
): Promise<PlazaTopic | null> {
  const topic = await loadViewableTopic(actor, topicId);
  if (!topic || !canViewTopicResponses(actor, topic)) {
    return null;
  }
  return topic;
}

function topicSubject(topic: PlazaTopic): InterviewSubjectRef {
  return { kind: "topic", id: topic.id };
}

/** 議題の回答の一覧（新しい順に1ページ分）と件数 */
export async function loadTopicResponses(
  actor: TopicActor,
  topicId: unknown,
  page: number
): Promise<TopicResponses | null> {
  const topic = await loadTopicWithViewableResponses(actor, topicId);
  if (!topic) {
    return null;
  }

  const subject = topicSubject(topic);
  const [sessions, totalCount] = await Promise.all([
    getInterviewSessions(subject, page),
    getInterviewSessionsCount(subject),
  ]);
  return { topic, subject, sessions, totalCount };
}

/** 議題の回答1件（会話ログと個別レポートを含む）。その議題の回答でなければ null */
export async function loadTopicResponseDetail(
  actor: TopicActor,
  topicId: unknown,
  sessionId: string
): Promise<TopicResponseDetail | null> {
  const topic = await loadTopicWithViewableResponses(actor, topicId);
  if (!topic) {
    return null;
  }

  const subject = topicSubject(topic);
  const session = await getInterviewSessionDetailOfSubject(subject, sessionId);
  if (!session) {
    return null;
  }
  return { topic, subject, session };
}

/**
 * 議題の詳細に出す回答の件数。回答を読めない議題（下書き・取り下げた議題）は null
 *
 * 件数は始まったインタビューの数（途中のもの、やり直しでアーカイブされたものを含む）。
 */
export async function loadTopicResponsesCount(
  actor: TopicActor,
  topic: PlazaTopic
): Promise<number | null> {
  if (!canViewTopicResponses(actor, topic)) {
    return null;
  }
  return getInterviewSessionsCount(topicSubject(topic));
}
