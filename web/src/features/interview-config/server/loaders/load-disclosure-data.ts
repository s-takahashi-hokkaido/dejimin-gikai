import "server-only";

import type { BillWithContent } from "@/features/bills/shared/types";
import { buildBulkModeSystemPrompt } from "@/features/interview-session/shared/utils/interview-logic/bulk-mode";
import { buildLoopModeSystemPrompt } from "@/features/interview-session/shared/utils/interview-logic/loop-mode";
import { buildSummarySystemPrompt } from "@/features/interview-session/shared/utils/build-summary-system-prompt";
import { subjectFromBill } from "@/features/interview-session/shared/utils/subject-from-bill";
import type { InterviewConfig } from "./get-interview-config";
import { getInterviewQuestions } from "./get-interview-questions";

export interface DisclosureData {
  billId: string;
  billName: string;
  interviewConfig: InterviewConfig;
  systemPrompt: string;
  summaryPrompt: string;
}

export async function loadDisclosureData(
  bill: BillWithContent,
  interviewConfig: NonNullable<InterviewConfig>
): Promise<DisclosureData> {
  const questions = await getInterviewQuestions(interviewConfig.id);
  // インタビューで使うのと同じ形で、開示するプロンプトを組み立てる
  const subject = subjectFromBill(bill);

  const mode = interviewConfig.mode ?? "loop";
  const buildSystemPrompt =
    mode === "bulk" ? buildBulkModeSystemPrompt : buildLoopModeSystemPrompt;

  const systemPrompt = buildSystemPrompt({
    subject,
    interviewConfig,
    questions,
    currentStage: "chat",
    askedQuestionIds: new Set(),
    remainingMinutes: null,
  });

  const summaryPrompt = buildSummarySystemPrompt({
    subject,
    interviewConfig,
    messages: [],
  });

  return {
    billId: bill.id,
    billName: bill.name,
    interviewConfig,
    systemPrompt,
    summaryPrompt,
  };
}
