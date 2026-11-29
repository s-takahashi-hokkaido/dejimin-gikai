import { after } from "next/server";
import {
  prepareScheduledTopicReports,
  runScheduledTopicReports,
} from "@/features/plaza-topics/server/services/topic-report-runner";
import { verifyInternalAuth } from "@/features/topic-analysis/server/utils/trigger-next-phase";
import { env } from "@/lib/env";

/**
 * AIインタビュー広場の定期実行（P9）。VPS の cron が毎日呼ぶ（infra/scripts/close-expired-plaza-topics.sh）
 *
 * 期限切れの議題をクローズし、レポートを作る必要がある議題（期限切れでクローズした議題と、
 * 作り損ねた・自動の再実行が止まった議題）の論点分析を始める。分析は応答を返した後に、1つずつ順に走らせる。
 *
 * 認証は論点分析の内部 API と同じく、REVALIDATE_SECRET の Bearer トークン（機能設計 §6-4）。
 * セッションを持たないので、middleware はログインを求めずに通す（isInternalApiPath）。
 */
export async function POST(request: Request) {
  try {
    verifyInternalAuth(request);
  } catch {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 機能フラグがオフなら何もしない。cron を公開前から（切り戻した後も）置いておけるように、失敗にはしない
  if (!env.plazaEnabled) {
    return Response.json({ enabled: false });
  }

  try {
    const plan = await prepareScheduledTopicReports(new Date());

    if (plan.reportTopicIds.length > 0) {
      after(() => runScheduledTopicReports(plan.reportTopicIds));
    }

    // クローズに失敗した議題があれば、ほかの処理を済ませたうえで 500 にする（cron のログに ERROR として残す）
    if (plan.closeFailedTopicIds.length > 0) {
      return Response.json(
        {
          enabled: true,
          ...plan,
          error: "期限切れの議題の一部をクローズできませんでした",
        },
        { status: 500 }
      );
    }

    return Response.json({ enabled: true, ...plan });
  } catch (error) {
    console.error("[TopicReport] Scheduled run failed:", error);
    return Response.json(
      { error: "期限切れの議題の処理に失敗しました" },
      { status: 500 }
    );
  }
}
