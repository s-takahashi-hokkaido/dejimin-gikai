"use server";

import { revalidatePath } from "next/cache";
import { getErrorMessage } from "@/lib/utils/get-error-message";
import type {
  TopicActionResult,
  TopicIdInput,
} from "../../shared/types/plaza-topic";
import { validateTopicDeletion } from "../../shared/utils/topic-permissions";
import { invalidatePlazaWebCacheIfPublished } from "../lib/invalidate-plaza-web-cache";
import { requirePlazaAuthor } from "../lib/plaza-access";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { loadTopicResponseState } from "../loaders/load-topic-response-state";
import { deleteOwnTopic } from "../repositories/plaza-topic-repository";

/**
 * 議題を削除する
 *
 * 自分の議題で、下書きか、回答が始まる前のオープン中の議題だけ削除できる（機能設計 §3）。
 * ほかの人の議題や回答が始まった議題は、Server Action を直接呼ばれても削除しない
 * （回答が始まった議題は DB のトリガーでも止める）。
 */
export async function deleteTopic(
  input: TopicIdInput
): Promise<TopicActionResult> {
  try {
    const actor = await requirePlazaAuthor();

    const topic = await loadViewableTopic(actor, input.id);
    if (!topic) {
      return { error: "議題が見つかりません" };
    }

    const denied = validateTopicDeletion(
      actor,
      topic,
      await loadTopicResponseState(topic.id)
    );
    if (denied) {
      return { error: denied };
    }

    const deleted = await deleteOwnTopic(actor, topic.id);
    if (!deleted) {
      return {
        error: "議題が見つからないか、削除できない状態に変わっています",
      };
    }

    revalidatePath("/plaza-topics");
    await invalidatePlazaWebCacheIfPublished(topic.status);
    return { success: true };
  } catch (error) {
    console.error("Delete interview topic error:", error);
    return {
      error: getErrorMessage(error, "議題の削除中にエラーが発生しました"),
    };
  }
}
