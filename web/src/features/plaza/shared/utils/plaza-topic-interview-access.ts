/**
 * 議題が、いまインタビューの回答を受け付けているか
 *
 * - `accepting`: オープン中で、取り下げていない。セッションの作成・メッセージの送信・完了ができる
 * - `closed`: クローズ済み（取り下げていない）。来訪者には「受付を終了しました」と出す
 * - `unavailable`: 下書き・取り下げ済み・存在しない。来訪者には見せない（404）
 *
 * 受付の可否は状態が正（期限ではない。期限切れのクローズは P9 の自動クローズが行う）。
 * 判定には、キャッシュした議題（getPlazaTopicDetail。最大10分古い）ではなく、DB から直接読んだ行を渡すこと。
 */
export type PlazaTopicInterviewAccess = "accepting" | "closed" | "unavailable";

export function plazaTopicInterviewAccess(
  topic: { status: string; withdrawn_at: string | null } | null
): PlazaTopicInterviewAccess {
  if (!topic || topic.withdrawn_at !== null) {
    return "unavailable";
  }
  if (topic.status === "open") {
    return "accepting";
  }
  if (topic.status === "closed") {
    return "closed";
  }
  return "unavailable";
}
