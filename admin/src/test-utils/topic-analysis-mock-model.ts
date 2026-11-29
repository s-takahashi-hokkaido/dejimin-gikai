import { MockLanguageModelV3 } from "ai/test";

/** モデルの呼び出しの引数（プロンプトと構造化出力のスキーマを含む） */
type LanguageModelV3CallOptions = Parameters<
  MockLanguageModelV3["doGenerate"]
>[0];

/**
 * 論点分析（step1〜step5）のテスト用の LLM
 *
 * 1つのモデルで全ステップに答える。どのステップの呼び出しかは、構造化出力のスキーマの項目名で見分ける。
 * 分類（step3）と論点別レポート（step4）は、プロンプトに書かれた ID をそのまま使って答える
 * （実在するレポート・セッションを指す答えにするため）。
 */

export type TopicAnalysisStep =
  | "extract"
  | "merge"
  | "classify"
  | "topic_report"
  | "bill_summary"
  | "topic_summary"
  | "topic_overview";

/** テストで使う論点名 */
export const MOCK_TOPIC_NAMES = [
  "朝の除雪を早めるべき",
  "除雪の費用負担を見直すべき",
] as const;

export type TopicAnalysisMockOptions = {
  /** 議題の全体サマリ（3欄）の答え。欄を欠けさせると、2節が無い出力のテストになる */
  topicSummary?: Record<string, unknown>;
  /** 議案の全体サマリの答え */
  billSummary?: string;
  /**
   * 議題の全体サマリを、最初のこの回数だけ2節の欠けた答えにする（その分析は失敗する）。
   * 失敗した後の自動の再実行のテストに使う
   */
  failTopicSummaryTimes?: number;
};

/** 2節（一致している点・割れている点）が欠けた、議題の全体サマリの答え */
const INVALID_TOPIC_SUMMARY = { overview: "全体像だけを書いた答え。" };

export const DEFAULT_TOPIC_SUMMARY = {
  overview: "通学路の除雪と、除雪の費用について声が寄せられた。",
  agreements: "- 子育て中の親と高齢者の両方が、朝の除雪の遅れに困っている",
  disagreements:
    "- 費用の負担について、町内会で持つべきという考えと、市が持つべきという考えに分かれた",
};

export const DEFAULT_TOPIC_OVERVIEW =
  "1件の回答から、朝の除雪の遅れが挙がった。";

export const DEFAULT_BILL_SUMMARY =
  "市民からは除雪の時間帯について意見が多かった。";

const FINISH = { unified: "stop" as const, raw: undefined };
const USAGE = {
  inputTokens: {
    total: 0,
    noCache: 0,
    cacheRead: 0,
    cacheWrite: 0,
  },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
};

/** 呼び出しのプロンプト（ユーザーメッセージの本文） */
export function promptTextOf(options: LanguageModelV3CallOptions): string {
  return options.prompt
    .map((message) =>
      message.role === "system"
        ? message.content
        : message.content
            .map((part) => (part.type === "text" ? part.text : ""))
            .join("")
    )
    .join("\n");
}

/** 呼び出しがどのステップのものか（スキーマの項目名で見分ける） */
export function stepOf(options: LanguageModelV3CallOptions): TopicAnalysisStep {
  const format = options.responseFormat;
  const schema =
    format?.type === "json" ? (format.schema as { properties?: object }) : {};
  const keys = Object.keys(schema?.properties ?? {});

  if (keys.includes("topics")) return "extract";
  if (keys.includes("merged_topics")) return "merge";
  if (keys.includes("classifications")) return "classify";
  if (keys.includes("references")) return "topic_report";
  if (keys.includes("summary")) return "bill_summary";
  if (keys.includes("agreements")) return "topic_summary";
  if (keys.includes("overview")) return "topic_overview";
  throw new Error(`Unexpected schema: ${keys.join(",")}`);
}

function answer(
  step: TopicAnalysisStep,
  prompt: string,
  options: TopicAnalysisMockOptions
) {
  switch (step) {
    case "extract":
      return { topics: MOCK_TOPIC_NAMES.map((name) => ({ name })) };
    case "merge":
      return {
        merged_topics: MOCK_TOPIC_NAMES.map((name) => ({
          name,
          original_names: [name],
        })),
      };
    case "classify": {
      // すべての意見を1つ目の論点に、奇数番目の意見は2つ目の論点にも分類する
      const matches = [
        ...prompt.matchAll(/\[report:([^,\]]+), index:(\d+)\]/g),
      ];
      return {
        classifications: matches.map((m, i) => ({
          interview_report_id: m[1],
          opinion_index: Number(m[2]),
          topic_names:
            i % 2 === 1 ? [...MOCK_TOPIC_NAMES] : [MOCK_TOPIC_NAMES[0]],
        })),
      };
    }
    case "topic_report": {
      const first = prompt.match(/\[session:([^,\]]+)[^\]]*\] (.+)\n(.+)/);
      if (!first) {
        throw new Error("論点別レポートのプロンプトに意見がありません");
      }
      const [, sessionId, title, content] = first;
      return {
        description: `この論点には次の声があった[ref:1]。`,
        references: [{ ref_id: 1, session_id: sessionId }],
        representative_opinions: [
          {
            session_id: sessionId,
            opinion_title: title,
            opinion_content: content,
          },
        ],
      };
    }
    case "bill_summary":
      return { summary: options.billSummary ?? DEFAULT_BILL_SUMMARY };
    case "topic_summary":
      return options.topicSummary ?? DEFAULT_TOPIC_SUMMARY;
    case "topic_overview":
      return { overview: DEFAULT_TOPIC_OVERVIEW };
  }
}

export function createTopicAnalysisMockModel(
  options: TopicAnalysisMockOptions = {}
): MockLanguageModelV3 {
  let failuresLeft = options.failTopicSummaryTimes ?? 0;
  return new MockLanguageModelV3({
    doGenerate: async (callOptions) => {
      const step = stepOf(callOptions);
      let result = answer(step, promptTextOf(callOptions), options);
      if (step === "topic_summary" && failuresLeft > 0) {
        failuresLeft -= 1;
        result = INVALID_TOPIC_SUMMARY;
      }
      const text = JSON.stringify(result);
      return {
        content: [{ type: "text" as const, text }],
        finishReason: FINISH,
        usage: USAGE,
        warnings: [],
      };
    },
  });
}

/** モデルに来た呼び出しを、ステップとプロンプトの組にする */
export function callsOf(model: MockLanguageModelV3) {
  return model.doGenerateCalls.map((call) => ({
    step: stepOf(call),
    prompt: promptTextOf(call),
  }));
}
