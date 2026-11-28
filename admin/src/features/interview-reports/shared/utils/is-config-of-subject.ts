import {
  type InterviewSubjectRef,
  subjectColumn,
} from "@/features/interview-config/shared/utils/interview-subject-ref";

/**
 * そのインタビュー設定が、指定した対象（議案か議題）のものか
 *
 * 議案は設定を複数持てるので、「対象の設定は1つ」を前提にせず、設定の側の列で確かめる。
 * 回答の詳細を URL の対象とセッションの ID の組で開くときに、ほかの対象（取り下げた議題など）の回答を
 * 開けてしまわないよう、これで確かめる。
 */
export function isConfigOfSubject(
  config: { bill_id: string | null; interview_topic_id: string | null },
  subject: InterviewSubjectRef
): boolean {
  return config[subjectColumn(subject)] === subject.id;
}
