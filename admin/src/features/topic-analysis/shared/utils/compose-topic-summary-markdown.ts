import { TOPIC_SUMMARY_HEADINGS } from "@dejimin-gikai/shared/topic-report";
import type { TopicOverallSummaryResult } from "../schemas";

/**
 * 議題の全体サマリの、必須の2節の見出し（機能設計 §6-2、設計思想 2-8）
 *
 * web のレポートの表示（P10）で節を探すときも同じ文言を使うので、`@dejimin-gikai/shared/topic-report` に置いている。
 */
export { TOPIC_SUMMARY_HEADINGS };

/**
 * 議題の全体サマリの3つの欄を、summary_md に保存する1つの Markdown にする（D3 §6-3）
 *
 * report-builder.ts は summary_md を「# 全体サマリ」の下に置き、論点を「## トピック」で並べる。
 * 2節も「##」にして、全体サマリ（#）の下の節にする。欄の中身は見出しを使わない約束（プロンプトで指示している）。
 *
 * 欄が空のときは例外にする（2節が無いレポートを保存しないため）。
 */
export function composeTopicSummaryMarkdown(
  summary: TopicOverallSummaryResult
): string {
  const overview = summary.overview.trim();
  const agreements = summary.agreements.trim();
  const disagreements = summary.disagreements.trim();

  if (overview === "" || agreements === "" || disagreements === "") {
    throw new Error("議題の全体サマリに空の欄があります");
  }

  return [
    overview,
    `## ${TOPIC_SUMMARY_HEADINGS.agreements}`,
    agreements,
    `## ${TOPIC_SUMMARY_HEADINGS.disagreements}`,
    disagreements,
  ].join("\n\n");
}
