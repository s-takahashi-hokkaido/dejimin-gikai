"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getErrorMessage } from "@/lib/utils/get-error-message";
import type {
  TopicActionResult,
  TopicIdInput,
} from "../../shared/types/plaza-topic";
import {
  buildTopicManualCloseRecord,
  validateTopicClose,
} from "../../shared/utils/topic-lifecycle";
import { invalidatePlazaWebCache } from "../lib/invalidate-plaza-web-cache";
import { requirePlazaAuthor } from "../lib/plaza-access";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { closeOwnOpenTopic } from "../repositories/plaza-topic-repository";
import { runTopicReport } from "../services/topic-report-runner";

/**
 * 自分のオープン中の議題をクローズする（回答の受付を終える）
 *
 * クローズは取り消せない。再オープンの経路は画面にも Server Action にも無く、DB のトリガーでも止めている（設計思想 2-6）。
 * クローズしたら、レポート（論点分析）を自動で作る（設計思想 2-5）。分析には数分かかるので、応答を返した後に走らせる。
 * 回答が0件なら分析しない（「回答なし」）。失敗したら自動で作り直し、それでも残ったものは定期実行と運営者の再実行が拾う。
 */
export async function closeTopic(
  input: TopicIdInput
): Promise<TopicActionResult> {
  try {
    const actor = await requirePlazaAuthor();

    const topic = await loadViewableTopic(actor, input.id);
    if (!topic) {
      return { error: "議題が見つかりません" };
    }

    const denied = validateTopicClose(actor, topic);
    if (denied) {
      return { error: denied };
    }

    const closed = await closeOwnOpenTopic(
      actor,
      topic.id,
      buildTopicManualCloseRecord(new Date())
    );
    if (!closed) {
      return {
        error: "議題が見つからないか、クローズできない状態に変わっています",
      };
    }

    after(async () => {
      try {
        const result = await runTopicReport(topic.id);
        console.log(
          `[TopicReport] Report after close: topic=${topic.id} status=${result.status}`
        );
      } catch (error) {
        console.error("[TopicReport] Report after close failed:", error);
      }
    });

    revalidatePath("/plaza-topics");
    revalidatePath(`/plaza-topics/${topic.id}`);
    await invalidatePlazaWebCache();
    return { success: true };
  } catch (error) {
    console.error("Close interview topic error:", error);
    return {
      error: getErrorMessage(error, "議題のクローズ中にエラーが発生しました"),
    };
  }
}
