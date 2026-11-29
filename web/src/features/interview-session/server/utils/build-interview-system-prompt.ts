import "server-only";

import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";
import type { getInterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config";
import type { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import { resolveInterviewMode } from "../../shared/utils/resolve-interview-mode";
import { bulkModeLogic } from "./interview-logic/bulk-mode";
import { loopModeLogic } from "./interview-logic/loop-mode";

const modeLogicMap = {
  bulk: bulkModeLogic,
  loop: loopModeLogic,
} as const;

/**
 * インタビュー用システムプロンプトを構築
 *
 * モードに応じて適切なロジックにルーティングする
 */
export function buildInterviewSystemPrompt({
  subject,
  interviewConfig,
  questions,
  nextQuestionId,
  currentStage,
  askedQuestionIds,
  remainingMinutes,
}: {
  subject: InterviewSubject | null;
  interviewConfig: Awaited<ReturnType<typeof getInterviewConfig>>;
  questions: Awaited<ReturnType<typeof getInterviewQuestions>>;
  nextQuestionId?: string;
  currentStage: "chat" | "summary" | "summary_complete";
  askedQuestionIds: Set<string>;
  remainingMinutes?: number | null;
}): string {
  // DBの設定からモードを取得（議題は loop に固定。D3 §4-1）
  const mode = resolveInterviewMode(
    subject?.ref.kind ?? null,
    interviewConfig?.mode
  );
  const logic = modeLogicMap[mode] ?? bulkModeLogic;

  return logic.buildSystemPrompt({
    subject,
    interviewConfig,
    questions,
    nextQuestionId,
    currentStage,
    askedQuestionIds,
    remainingMinutes,
  });
}

export { buildSummarySystemPrompt } from "../../shared/utils/build-summary-system-prompt";
