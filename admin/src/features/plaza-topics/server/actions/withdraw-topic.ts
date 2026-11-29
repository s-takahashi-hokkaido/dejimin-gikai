"use server";

import { revalidatePath } from "next/cache";
import { getErrorMessage } from "@/lib/utils/get-error-message";
import type {
  TopicActionResult,
  WithdrawTopicInput,
} from "../../shared/types/plaza-topic";
import {
  buildTopicWithdrawalRecords,
  normalizeTopicWithdrawalReason,
  validateTopicWithdrawal,
} from "../../shared/utils/topic-withdrawal";
import { invalidatePlazaWebCache } from "../lib/invalidate-plaza-web-cache";
import { requirePlazaOperator } from "../lib/plaza-access";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { withdrawPublishedTopic } from "../repositories/plaza-topic-repository";

/**
 * 問題のある議題（とそのレポート）を、運営者が取り下げる（P11。機能設計 §5-2）
 *
 * - 運営者だけが使える。議員・出馬者は、自分の議題でも使えない（作成者が不利な結果を隠す経路を作らない。設計思想 2-5）
 * - 理由は必須。変更履歴（admin_audit_logs）に、実行者と理由が残る
 * - オープン中の議題は、取り下げと同時にクローズする（回答の受付を終え、作成者の1枠が空く）。レポートは作らない
 * - 取り下げは取り消せない（画面にも Server Action にも経路が無く、DB のトリガーでも止めている）
 *
 * 取り下げた議題は、来訪者の画面（一覧・詳細・レポート・レポート一覧・個別レポート・検索）のどこにも出さない。
 * web のキャッシュ（議題詳細とレポートの欄）を更新して、すぐに見えなくする。
 */
export async function withdrawTopic(
  input: WithdrawTopicInput
): Promise<TopicActionResult> {
  try {
    const actor = await requirePlazaOperator();

    const reason = normalizeTopicWithdrawalReason(input.reason);
    if (!reason.ok) {
      return { error: reason.error };
    }

    const topic = await loadViewableTopic(actor, input.id);
    if (!topic) {
      return { error: "議題が見つかりません" };
    }

    const denied = validateTopicWithdrawal(actor, topic);
    if (denied) {
      return { error: denied };
    }

    const outcome = await withdrawPublishedTopic(
      actor,
      topic.id,
      buildTopicWithdrawalRecords(reason.value, new Date())
    );
    if (outcome === "not_updated") {
      return {
        error: "議題が見つからないか、取り下げられない状態に変わっています",
      };
    }

    console.log(
      `[PlazaTopic] Withdrawn by operator: topic=${topic.id} outcome=${outcome} actor=${actor.id}`
    );

    revalidatePath("/plaza-topics");
    revalidatePath(`/plaza-topics/${topic.id}`);
    await invalidatePlazaWebCache();
    return { success: true };
  } catch (error) {
    console.error("Withdraw interview topic error:", error);
    return {
      error: getErrorMessage(error, "議題の取り下げ中にエラーが発生しました"),
    };
  }
}
