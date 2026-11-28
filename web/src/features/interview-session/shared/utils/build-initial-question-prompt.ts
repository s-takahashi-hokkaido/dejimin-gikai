/** 対象が引けなかったときの見出し（P4 より前と同じ） */
const FALLBACK_HEADING = "この議案";

/**
 * 最初の質問を生成するプロンプトを組み立てる
 *
 * インタビューのシステムプロンプトに、開始の指示（挨拶・最初の質問・クイックリプライ）を足す。
 * 文面は P4 より前の `generate-initial-question.ts` と同じ。議題の文面は P7 で分ける
 *
 * @param heading 対象の見出し（`InterviewSubjectWithHeading.heading`）。対象が引けなければ null
 */
export function buildInitialQuestionPrompt({
  systemPrompt,
  heading,
  firstQuestionId,
}: {
  systemPrompt: string;
  heading: string | null;
  firstQuestionId: string | undefined;
}): string {
  const subjectTitle = heading ?? FALLBACK_HEADING;
  return `${systemPrompt}\n\n## 重要: これはインタビューの開始です。ユーザーからのメッセージはありません。事前定義質問の最初の質問から始めてください。挨拶は温かく丁寧に（2文程度）、「${subjectTitle}」についてのインタビューであることを明確に伝えた上で、すぐに最初の質問をしてください。最初の質問にクイックリプライが設定されている場合は、必ず quick_replies フィールドに含めてください。${firstQuestionId ? `最初の質問は ID: ${firstQuestionId} であり、レスポンスの question_id にこの値を含めてください。` : ""}`;
}
