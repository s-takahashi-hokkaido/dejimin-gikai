import { NextResponse } from "next/server";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import { INTERVIEW_NOT_ACCEPTING_MESSAGE } from "@/features/chat/shared/utils/user-facing-error-message";
import { updateReportPublicSetting } from "@/features/interview-report/server/repositories/interview-report-repository";
import { assertSessionAcceptsResponses } from "@/features/interview-session/server/services/assert-interview-accepts-responses";
import { completeInterviewSession } from "@/features/interview-session/server/services/complete-interview-session";
import { verifySessionOwnership } from "@/features/interview-session/server/utils/verify-session-ownership";

export async function POST(req: Request) {
  const { sessionId, isPublic } = await req.json();

  if (!sessionId) {
    return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
  }

  const ownershipResult = await verifySessionOwnership(sessionId);
  if (!ownershipResult.authorized) {
    return NextResponse.json({ error: ownershipResult.error }, { status: 403 });
  }

  try {
    // 受付を終えた議題には回答を提出させない（P7。画面を開いたままクローズされた場合を含む）
    await assertSessionAcceptsResponses(sessionId);

    const report = await completeInterviewSession({
      sessionId,
    });

    if (typeof isPublic === "boolean") {
      await updateReportPublicSetting(report.id, isPublic);
    }

    return NextResponse.json({ report });
  } catch (error) {
    if (
      error instanceof ChatError &&
      error.code === ChatErrorCode.INTERVIEW_NOT_ACCEPTING
    ) {
      return NextResponse.json(
        { error: INTERVIEW_NOT_ACCEPTING_MESSAGE },
        { status: 409 }
      );
    }
    console.error("Complete interview error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to complete interview",
      },
      { status: 500 }
    );
  }
}
