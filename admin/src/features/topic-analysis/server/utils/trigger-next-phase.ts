import "server-only";
import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { resolveAdminBaseUrl } from "@/lib/utils/resolve-admin-base-url";

/**
 * 次フェーズのAPI routeを内部fetchで起動する
 *
 * REVALIDATE_SECRET を Bearer token として使用し、
 * 自己呼び出しURLは ADMIN_INTERNAL_URL（未設定なら NEXT_PUBLIC_APP_URL）を使用する。
 * body は `{ versionId, subject }`（対象は議案か議題。D2 §6-5）
 */
export async function triggerNextPhase(
  phase: 1 | 2 | 3,
  versionId: string,
  subject: InterviewSubjectRef
): Promise<void> {
  const baseUrl = resolveAdminBaseUrl(
    process.env.ADMIN_INTERNAL_URL,
    process.env.NEXT_PUBLIC_APP_URL
  );
  const secret = process.env.REVALIDATE_SECRET;

  if (!secret) {
    throw new Error(
      "REVALIDATE_SECRET is not configured for internal phase trigger"
    );
  }

  const url = `${baseUrl}/api/topic-analysis/phases/phase${phase}`;

  console.log(`[TopicAnalysis] Triggering phase ${phase}: ${url}`);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
    },
    // 議案のときは旧形式の billId も送る。デプロイの途中で古い版のフェーズが受けても、
    // 次のフェーズへ対象を渡せるようにするため（古い版は billId だけを読む）
    body: JSON.stringify({
      versionId,
      subject,
      ...(subject.kind === "bill" ? { billId: subject.id } : {}),
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to trigger phase ${phase}: ${response.status} ${errorText}`
    );
  }
}

/**
 * 内部フェーズAPI routeの認証を検証する
 */
export function verifyInternalAuth(request: Request): void {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    throw new Error("REVALIDATE_SECRET is not configured");
  }

  const authHeader = request.headers.get("Authorization");
  if (!authHeader || authHeader !== `Bearer ${secret}`) {
    throw new Error("Unauthorized: Invalid bearer token");
  }
}
