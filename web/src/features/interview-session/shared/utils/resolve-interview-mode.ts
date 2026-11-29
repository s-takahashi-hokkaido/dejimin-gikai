import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

export type InterviewMode = "loop" | "bulk";

/**
 * インタビューのモードを、対象の種類と設定から決める
 *
 * 議題は loop（都度深掘り）に固定する（D3 §4-1）。admin でも loop で保存するが、
 * ほかの経路で bulk の設定になっていても、議題には bulk の文面（議題に対応していない）を使わない。
 * 議案は設定のまま（設定が無ければ loop。対象を抽象化する前と同じ）。
 */
export function resolveInterviewMode(
  subjectKind: InterviewSubjectKind | null,
  configMode: InterviewMode | null | undefined
): InterviewMode {
  if (subjectKind === "topic") {
    return "loop";
  }
  return configMode ?? "loop";
}
