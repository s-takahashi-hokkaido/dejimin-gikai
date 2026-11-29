"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createTopicAnalysisVersion } from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import { getErrorMessage } from "@/lib/utils/get-error-message";
import type {
  TopicActionResult,
  TopicIdInput,
} from "../../shared/types/plaza-topic";
import { invalidatePlazaWebCache } from "../lib/invalidate-plaza-web-cache";
import { requirePlazaOperator } from "../lib/plaza-access";
import { loadViewableTopic } from "../loaders/load-plaza-topics";
import { runTopicReportVersion } from "../services/topic-report-runner";

/** 再実行できないときの理由（分析を始めた結果ごと） */
const RETRY_DENIED_MESSAGES = {
  in_progress: "レポートはいま作成中です。終わるまでお待ちください",
  already_completed: "レポートはすでに完了しています。作り直しはできません",
  no_responses: "完了した回答が無いため、レポートは作成しません",
  attempts_exhausted: "レポートを再実行できませんでした",
  withdrawn: "取り下げた議題のレポートは作成しません",
} as const;

/**
 * 失敗したレポート（論点分析）の生成を、運営者が再実行する（機能設計 §5-2・§6-1）
 *
 * 作成が始まる前にサーバーが止まった議題（クローズ済みでバージョンが無く、回答がある）も、定期実行を待たずに始められる。
 *
 * - 運営者だけが使える。議員・出馬者は、自分の議題でも使えない（作成者がレポートを作り直す経路を作らない。設計思想 2-5）
 * - 作成中・完了のレポートがある議題は再実行しない（完了したレポートは作り直さない）
 * - 取り下げた議題は再実行しない（来訪者に出さないレポートを作らない。P11）
 * - 自動の再実行（K9）を使い切った後でも、1回ずつ再実行できる。この実行が失敗しても、その場では作り直さない
 *   （試した回数が自動の上限に満たなければ、定期実行が拾い直す）
 */
export async function retryTopicReport(
  input: TopicIdInput
): Promise<TopicActionResult> {
  try {
    const actor = await requirePlazaOperator();

    const topic = await loadViewableTopic(actor, input.id);
    if (!topic) {
      return { error: "議題が見つかりません" };
    }
    if (topic.status !== "closed") {
      return { error: "レポートは、議題をクローズした後に作成します" };
    }

    const start = await createTopicAnalysisVersion(topic.id, {
      mode: "manual",
    });
    if (start.status !== "created") {
      return { error: RETRY_DENIED_MESSAGES[start.status] };
    }

    console.log(
      `[TopicReport] Retry by operator: topic=${topic.id} version=${start.versionId} actor=${actor.id}`
    );
    after(() => runTopicReportVersion(topic.id, start.versionId));

    revalidatePath(`/plaza-topics/${topic.id}`);
    // 来訪者の画面も「作成中」にする（終わったときにも runTopicReportVersion が更新する）
    await invalidatePlazaWebCache();
    return { success: true };
  } catch (error) {
    console.error("Retry topic report error:", error);
    return {
      error: getErrorMessage(error, "レポートの再実行中にエラーが発生しました"),
    };
  }
}
