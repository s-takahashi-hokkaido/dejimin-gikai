import { after } from "next/server";
import { requireAdmin } from "@/features/auth/server/lib/auth-server";
import { createVersion } from "@/features/topic-analysis/server/repositories/topic-analysis-repository";
import { executeAnalysisPipeline } from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import { parseAnalysisSubject } from "@/features/topic-analysis/shared/utils/parse-analysis-request";

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    await requireAdmin();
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

  const subject = parseAnalysisSubject(body);
  if (!subject) {
    return new Response(JSON.stringify({ error: "subject is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 議題の論点分析は、クローズしたときにだけ自動で始める（機能設計 §2 の決定 5。起動は P9）。
  // 運営者のボタンから、オープン中の議題などを分析できないように、ここでは議案だけを受け付ける
  if (subject.kind !== "bill") {
    return new Response(
      JSON.stringify({
        error: "議題の論点分析は、クローズしたときに自動で始まります",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const version = await createVersion(subject);

    after(async () => {
      try {
        await executeAnalysisPipeline(version.id, subject);
      } catch (error) {
        console.error("[TopicAnalysis] Pipeline failed:", error);
      }
    });

    return new Response(
      JSON.stringify({ success: true, versionId: version.id }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Topic analysis failed:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "解析に失敗しました",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
