import { describe, expect, it } from "vitest";
import { topicOverallSummarySchema } from "../schemas";
import {
  composeTopicSummaryMarkdown,
  TOPIC_SUMMARY_HEADINGS,
} from "./compose-topic-summary-markdown";

describe("composeTopicSummaryMarkdown", () => {
  it("全体像の後に、必須の2節を固定の見出しで並べる", () => {
    expect(
      composeTopicSummaryMarkdown({
        overview: "除雪について、通学路と高齢者の外出の声が寄せられた。",
        agreements:
          "- 子育て中の親と高齢者の両方が、朝の除雪の遅れに困っている",
        disagreements:
          "- 費用の負担について、町内会で持つべきという考えと、市が持つべきという考えに分かれた",
      })
    ).toBe(
      [
        "除雪について、通学路と高齢者の外出の声が寄せられた。",
        "## 立場を越えて一致している点",
        "- 子育て中の親と高齢者の両方が、朝の除雪の遅れに困っている",
        "## 割れている点とその理由",
        "- 費用の負担について、町内会で持つべきという考えと、市が持つべきという考えに分かれた",
      ].join("\n\n")
    );
  });

  it("欄の前後の空白と改行を落とす", () => {
    expect(
      composeTopicSummaryMarkdown({
        overview: "\n全体像\n",
        agreements: "  - 一致  ",
        disagreements: "- 相違\n\n",
      })
    ).toBe(
      "全体像\n\n## 立場を越えて一致している点\n\n- 一致\n\n## 割れている点とその理由\n\n- 相違"
    );
  });

  it.each([
    ["overview", { overview: " ", agreements: "a", disagreements: "d" }],
    ["agreements", { overview: "o", agreements: "", disagreements: "d" }],
    ["disagreements", { overview: "o", agreements: "a", disagreements: "\n" }],
  ])("%s が空なら例外", (_, summary) => {
    expect(() => composeTopicSummaryMarkdown(summary)).toThrow();
  });

  it("見出しは機能設計 §6-2 の2節", () => {
    expect(TOPIC_SUMMARY_HEADINGS).toEqual({
      agreements: "立場を越えて一致している点",
      disagreements: "割れている点とその理由",
    });
  });
});

describe("topicOverallSummarySchema（2節が無い出力は失敗）", () => {
  const valid = {
    overview: "全体像",
    agreements: "- 一致している点",
    disagreements: "- 割れている点",
  };

  it("3つの欄がそろっていれば通る", () => {
    expect(topicOverallSummarySchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    "agreements",
    "disagreements",
    "overview",
  ] as const)("%s が欠けていれば失敗", (key) => {
    const { [key]: _omitted, ...rest } = valid;
    expect(topicOverallSummarySchema.safeParse(rest).success).toBe(false);
  });

  it.each([
    "agreements",
    "disagreements",
  ] as const)("%s が空・空白だけなら失敗", (key) => {
    expect(
      topicOverallSummarySchema.safeParse({ ...valid, [key]: "" }).success
    ).toBe(false);
    expect(
      topicOverallSummarySchema.safeParse({ ...valid, [key]: "  \n " }).success
    ).toBe(false);
  });

  it("議案の形（summary だけ）は通らない", () => {
    expect(
      topicOverallSummarySchema.safeParse({ summary: "まとめ" }).success
    ).toBe(false);
  });
});
