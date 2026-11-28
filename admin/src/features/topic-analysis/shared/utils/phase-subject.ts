import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import type { AnalysisSubject, PhaseData } from "../types";

/**
 * フェーズ間（phase_data）での、分析の対象の受け渡し
 *
 * 対象のタイトル・要約は phase_data に保存して次のフェーズへ渡す。
 * 項目名を bill_title / bill_summary から subject_title / subject_summary に改めたので、
 * 改める前に保存された実行中のバージョンも読めるように、古い名前にも戻って読む（D2 §6-5）。
 */

/** phase_data に書き込む対象の項目（新しい名前だけを書く） */
export function toPhaseSubjectFields(
  subject: AnalysisSubject
): Pick<PhaseData, "subject_title" | "subject_summary" | "subject_body_md"> {
  return {
    subject_title: subject.title,
    subject_summary: subject.summary,
    // 本文を使うのは議題のプロンプトだけ。議案の本文は長いので保存しない
    ...(subject.ref.kind === "topic"
      ? { subject_body_md: subject.bodyMd }
      : {}),
  };
}

/** phase_data から対象を読む。タイトルが無い（壊れた phase_data）ときは例外にする */
export function readPhaseSubject(
  phaseData: PhaseData,
  ref: InterviewSubjectRef
): AnalysisSubject {
  const title = phaseData.subject_title ?? phaseData.bill_title;
  if (title === undefined) {
    throw new Error("phase_data に分析の対象のタイトルがありません");
  }

  if (ref.kind === "topic" && phaseData.subject_body_md === undefined) {
    throw new Error("phase_data に議題の本文がありません");
  }

  return {
    ref,
    title,
    summary: phaseData.subject_summary ?? phaseData.bill_summary ?? "",
    bodyMd: phaseData.subject_body_md ?? "",
  };
}
