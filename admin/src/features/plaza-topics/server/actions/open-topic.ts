"use server";

import { revalidatePath } from "next/cache";
import { getErrorMessage } from "@/lib/utils/get-error-message";
import type {
  TopicActionResult,
  TopicIdInput,
} from "../../shared/types/plaza-topic";
import {
  buildTopicOpenRecord,
  TOPIC_ALREADY_OPEN_MESSAGE,
  validateTopicOpen,
} from "../../shared/utils/topic-lifecycle";
import { invalidatePlazaWebCache } from "../lib/invalidate-plaza-web-cache";
import { requirePlazaAuthor } from "../lib/plaza-access";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { loadTopicOpenContext } from "../loaders/load-topic-open-context";
import { openOwnDraftTopic } from "../repositories/plaza-topic-repository";

/**
 * 自分の下書きをオープンする（来訪者に公開し、回答を受け付け始める）
 *
 * - オープン中の議題は1人1つ（設計思想 2-3）。ここで確かめたうえで、同時に押された場合は DB の部分ユニークインデックスが止める
 * - インタビュー設定（テーマと質問）と本文が要る。確かめた後に別の画面で消された場合は、DB の関数が止める
 * - 期限（オープンから30日）と、オープン時点の作成者の名前・ロール・会派名の写し（K7）を書き込む
 * - 回答の受付は議題の状態で決まる。議題のインタビュー設定の status は使わない（D2 §6-2）ので触らない
 */
export async function openTopic(
  input: TopicIdInput
): Promise<TopicActionResult> {
  try {
    const actor = await requirePlazaAuthor();

    const topic = await loadViewableTopic(actor, input.id);
    if (!topic) {
      return { error: "議題が見つかりません" };
    }

    const denied = validateTopicOpen(
      actor,
      topic,
      await loadTopicOpenContext(actor.id, topic.id)
    );
    if (denied) {
      return { error: denied };
    }

    const record = buildTopicOpenRecord(topic.author, new Date());
    if (!record.ok) {
      return { error: record.error };
    }

    const outcome = await openOwnDraftTopic(actor, topic.id, record.value);
    if (outcome === "already_open") {
      return { error: TOPIC_ALREADY_OPEN_MESSAGE };
    }
    if (outcome === "not_ready") {
      return {
        error:
          "本文・テーマ・質問がそろっていないため、オープンできません。画面を更新して確かめてください",
      };
    }
    if (outcome === "not_updated") {
      return {
        error: "議題が見つからないか、オープンできない状態に変わっています",
      };
    }

    revalidatePath("/plaza-topics");
    revalidatePath(`/plaza-topics/${topic.id}`);
    await invalidatePlazaWebCache();
    return { success: true };
  } catch (error) {
    console.error("Open interview topic error:", error);
    return {
      error: getErrorMessage(error, "議題のオープン中にエラーが発生しました"),
    };
  }
}
