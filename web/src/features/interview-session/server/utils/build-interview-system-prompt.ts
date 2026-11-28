import "server-only";

import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";
import type { getInterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config";
import type { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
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
  // DBの設定からモードを取得
  const mode = interviewConfig?.mode ?? "loop";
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
