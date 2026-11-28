import { describe, expect, it } from "vitest";
import {
  callsOf,
  createTopicAnalysisMockModel,
  DEFAULT_BILL_SUMMARY,
  DEFAULT_TOPIC_OVERVIEW,
  DEFAULT_TOPIC_SUMMARY,
} from "@/test-utils/topic-analysis-mock-model";
import type { AnalysisSubject } from "../../shared/types";
import { composeTopicSummaryMarkdown } from "../../shared/utils/compose-topic-summary-markdown";
import {
  TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW,
  TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
} from "../../shared/utils/plan-topic-summary";
import { generateOverallSummary } from "./step5-generate-summary";

/**
 * Step 5: 全体サマリ（LLM はモックに差し替える）
 *
 * DB に触らないので、単体テストで確かめる。パイプライン全体は topic-analysis-orchestrator.integration.test.ts。
 */

const TOPIC: AnalysisSubject = {
  ref: { kind: "topic", id: "topic-1" },
  title: "冬の除雪で、いちばん困っていることは何ですか",
  summary: "",
  bodyMd: "## 聞きたいこと",
};

const BILL: AnalysisSubject = {
  ref: { kind: "bill", id: "bill-1" },
  title: "除雪条例の改正",
  summary: "要約",
  bodyMd: "",
};

const TOPICS = [
  { name: "朝の除雪を早めるべき", description_md: "説明", opinionsCount: 3 },
];

describe("generateOverallSummary（議題）", () => {
  it("3欄を書かせ、必須の2節つきの Markdown にする", async () => {
    const model = createTopicAnalysisMockModel();
    const summaryMd = await generateOverallSummary({
      topics: TOPICS,
      subject: TOPIC,
      totalOpinionsCount: 3,
      totalSessionsCount: 3,
      respondentsCount: 3,
      model,
    });

    expect(summaryMd).toBe(composeTopicSummaryMarkdown(DEFAULT_TOPIC_SUMMARY));
    expect(callsOf(model).map((c) => c.step)).toEqual(["topic_summary"]);
  });

  it.each([
    [
      "割れている点が欠けた",
      {
        overview: DEFAULT_TOPIC_SUMMARY.overview,
        agreements: DEFAULT_TOPIC_SUMMARY.agreements,
      },
    ],
    [
      "一致している点が欠けた",
      {
        overview: DEFAULT_TOPIC_SUMMARY.overview,
        disagreements: DEFAULT_TOPIC_SUMMARY.disagreements,
      },
    ],
    ["一致している点が空だった", { ...DEFAULT_TOPIC_SUMMARY, agreements: "" }],
    [
      "割れている点が空白だけだった",
      { ...DEFAULT_TOPIC_SUMMARY, disagreements: " \n " },
    ],
    ["議案の形（summary だけ）で返した", { summary: "まとめ" }],
  ])("%s出力は失敗にする", async (_, topicSummary) => {
    const model = createTopicAnalysisMockModel({ topicSummary });
    await expect(
      generateOverallSummary({
        topics: TOPICS,
        subject: TOPIC,
        totalOpinionsCount: 3,
        totalSessionsCount: 3,
        respondentsCount: 3,
        model,
      })
    ).rejects.toThrow();
  });

  it("論点に整理できた回答が1件なら全体像だけを書かせ、2節は定型の文にする", async () => {
    const model = createTopicAnalysisMockModel();
    const summaryMd = await generateOverallSummary({
      topics: TOPICS,
      subject: TOPIC,
      totalOpinionsCount: 2,
      totalSessionsCount: 1,
      respondentsCount: 1,
      model,
    });

    expect(summaryMd).toBe(
      composeTopicSummaryMarkdown({
        overview: DEFAULT_TOPIC_OVERVIEW,
        agreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
        disagreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
      })
    );
    expect(callsOf(model).map((c) => c.step)).toEqual(["topic_overview"]);
  });

  it("完了したインタビューが複数でも、意見を寄せたのが1件なら全体像だけを書かせる", async () => {
    const model = createTopicAnalysisMockModel();
    await generateOverallSummary({
      topics: TOPICS,
      subject: TOPIC,
      totalOpinionsCount: 2,
      totalSessionsCount: 3,
      respondentsCount: 1,
      model,
    });

    expect(callsOf(model).map((c) => c.step)).toEqual(["topic_overview"]);
  });

  it("論点が0件なら LLM を呼ばず、定型の文にする", async () => {
    const model = createTopicAnalysisMockModel();
    const summaryMd = await generateOverallSummary({
      topics: [],
      subject: TOPIC,
      totalOpinionsCount: 4,
      totalSessionsCount: 3,
      respondentsCount: 3,
      model,
    });

    expect(summaryMd).toContain(TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW);
    expect(summaryMd).toContain("## 立場を越えて一致している点");
    expect(summaryMd).toContain("## 割れている点とその理由");
    expect(model.doGenerateCalls).toHaveLength(0);
  });
});

describe("generateOverallSummary（議案）", () => {
  it("従来どおり、1つの文章をそのまま返す", async () => {
    const model = createTopicAnalysisMockModel();
    const summaryMd = await generateOverallSummary({
      topics: TOPICS,
      subject: BILL,
      totalOpinionsCount: 3,
      totalSessionsCount: 2,
      respondentsCount: 2,
      model,
    });

    expect(summaryMd).toBe(DEFAULT_BILL_SUMMARY);
    expect(callsOf(model).map((c) => c.step)).toEqual(["bill_summary"]);
  });
});
