import { plazaTopicInterviewAccess } from "@/features/plaza/shared/utils/plaza-topic-interview-access";

/** インタビュー設定の対象と、対象が議題ならその状態（interview_configs と interview_topics の join） */
export type InterviewConfigSubjectState = {
  interview_topic_id: string | null;
  interview_topics: { status: string; withdrawn_at: string | null } | null;
};

/**
 * そのインタビュー設定で、いま回答（セッションの作成・メッセージの送信・完了・やり直し）を受け付けるか
 *
 * - 議題の設定: 議題がオープン中で、取り下げていないときだけ受け付ける（P7。画面を開いたままクローズされた場合も拒む）
 * - 議案の設定: これまでどおり受け付ける（議案の受付の可否は、ここでは変えない）
 */
export function interviewConfigAcceptsResponses(
  config: InterviewConfigSubjectState
): boolean {
  if (config.interview_topic_id === null) {
    return true;
  }
  return plazaTopicInterviewAccess(config.interview_topics) === "accepting";
}
