import "server-only";

import { findInterviewQuestionsByConfigId } from "@/features/interview-config/server/repositories/interview-config-repository";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import {
  buildPlazaTopicDisclosure,
  type PlazaTopicDisclosure,
} from "../../shared/utils/build-plaza-topic-disclosure";
import { loadPlazaTopicInterview } from "./load-plaza-topic-interview";

/** 議題のAIインタビューの情報開示ページに渡す議題と開示の中身 */
export type PlazaTopicDisclosurePageData = {
  topic: PlazaTopicDetail;
  disclosure: PlazaTopicDisclosure;
};

/**
 * 議題のAIインタビューの情報開示ページ（/plaza/[topicId]/interview/disclosure）のために、議題とプロンプトを読む
 *
 * 説明ページ（loadPlazaTopicInterview）と同じく、下書き・取り下げ済み・無い議題・設定が無い議題は null（404）。
 * クローズ済みの議題でも開示する（レポートを読む人が、どう聞いたかを確かめられるように）。
 *
 * 質問は、読み込みに失敗したら空にせず例外にする（getInterviewQuestions は空にする）。
 * 質問の欠けたプロンプトを「AIに与えている指示の全文」として出さないため。
 */
export async function loadPlazaTopicDisclosure(
  topicId: string
): Promise<PlazaTopicDisclosurePageData | null> {
  const data = await loadPlazaTopicInterview(topicId);
  if (!data) return null;

  const questions = await findInterviewQuestionsByConfigId(data.config.id);

  return {
    topic: data.topic,
    disclosure: buildPlazaTopicDisclosure({
      topic: data.topic,
      config: data.config,
      questions,
    }),
  };
}
