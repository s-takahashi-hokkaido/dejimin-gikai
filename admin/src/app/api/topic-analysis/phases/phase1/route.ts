import { updateVersionStatus } from "@/features/topic-analysis/server/repositories/topic-analysis-repository";
import { executePhase1 } from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import {
  triggerNextPhase,
  verifyInternalAuth,
} from "@/features/topic-analysis/server/utils/trigger-next-phase";
import {
  parseAnalysisPhaseRequest,
  readVersionId,
} from "@/features/topic-analysis/shared/utils/parse-analysis-request";

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    verifyInternalAuth(request);
  } catch {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // body は { versionId, subject }。デプロイ途中の旧形式 { versionId, billId } も読む
  const parsed = parseAnalysisPhaseRequest(body);
  if (!parsed) {
    const versionId = readVersionId(body);
    if (versionId) {
      await updateVersionStatus(
        versionId,
        "failed",
        "フェーズの呼び出しに対象がありません"
      ).catch((e) =>
        console.error("[TopicAnalysis] Failed to update status:", e)
      );
    }
    return new Response(
      JSON.stringify({ error: "versionId and subject are required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
  const { versionId, subject } = parsed;

  try {
    await executePhase1(versionId, subject);
    await triggerNextPhase(2, versionId, subject);
    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[TopicAnalysis] Phase 1 failed:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Phase 1 failed";
    await updateVersionStatus(versionId, "failed", errorMessage).catch((e) =>
      console.error("[TopicAnalysis] Failed to update status:", e)
    );
    return new Response(JSON.stringify({ error: "Phase 1 failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
