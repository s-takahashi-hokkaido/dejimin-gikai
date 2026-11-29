import { plazaTopicInterviewAccess } from "@/features/plaza/shared/utils/plaza-topic-interview-access";

/** インタビュー設定の対象と、対象が議題ならその状態（interview_configs と interview_topics の join） */
export type InterviewConfigSubjectState = {
  interview_topic_id: string | null;
  interview_topics: { status: string; withdrawn_at: string | null } | null;
};

/**
 * AIインタビュー広場の機能フラグ（`siteConfig.features.plaza`）
 *
 * 受付の判定の関数は、既定で本物のフラグを読む。結合テストでは、公開前（フラグがオフ）のままオープン中の議題の流れを
 * 確かめるために、`plazaEnabled: true` を渡す（外部の設定を DI で差し替える。vi.mock は使わない）
 */
export type PlazaFlagOptions = {
  plazaEnabled?: boolean;
};

/**
 * そのインタビュー設定で、いま回答（セッションの作成・メッセージの送信・完了・やり直し）を受け付けるか
 *
 * - 議題の設定: 広場が公開されていて（機能フラグがオン）、議題がオープン中で、取り下げていないときだけ受け付ける
 *   （P7。画面を開いたままクローズされた場合も拒む。フラグがオフの間は、画面だけでなく API からも受け付けない）
 * - 議案の設定: これまでどおり受け付ける（議案の受付の可否は、ここでは変えない）
 */
export function interviewConfigAcceptsResponses(
  config: InterviewConfigSubjectState,
  { plazaEnabled }: { plazaEnabled: boolean }
): boolean {
  if (config.interview_topic_id === null) {
    return true;
  }
  return (
    plazaEnabled &&
    plazaTopicInterviewAccess(config.interview_topics) === "accepting"
  );
}
