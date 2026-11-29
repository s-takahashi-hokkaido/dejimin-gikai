import { describe, expect, it } from "vitest";
import {
  isTopicResponsesInsufficient,
  resolveTopicReportState,
  splitTopicSummaryMarkdown,
  TOPIC_REPORT_SUFFICIENT_RESPONSES,
  TOPIC_SUMMARY_HEADINGS,
} from "./topic-report";

describe("isTopicResponsesInsufficient", () => {
  it("基準は10件", () => {
    expect(TOPIC_REPORT_SUFFICIENT_RESPONSES).toBe(10);
  });

  it.each([1, 2, 9])("%i 件は回答数不足", (count) => {
    expect(isTopicResponsesInsufficient(count)).toBe(true);
  });

  it.each([10, 11, 100])("%i 件は回答数不足ではない", (count) => {
    expect(isTopicResponsesInsufficient(count)).toBe(false);
  });
});

describe("resolveTopicReportState", () => {
  const version = (id: string, status: string) => ({ id, status });

  it.each(["draft", "open"])(
    "%s の議題は、バージョンや回答があってもクローズ前として扱う",
    (topicStatus) => {
      expect(
        resolveTopicReportState({
          topicStatus,
          completedResponsesCount: 3,
          versions: [version("v1", "completed")],
        })
      ).toEqual({ kind: "not_closed" });
    }
  );

  it("完了したバージョンがあれば完了（前に失敗したバージョンがあっても）", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 3,
        versions: [version("v2", "completed"), version("v1", "failed")],
      })
    ).toEqual({ kind: "completed", versionId: "v2" });
  });

  it.each(["pending", "running"])(
    "%s のバージョンがあれば作成中",
    (status) => {
      expect(
        resolveTopicReportState({
          topicStatus: "closed",
          completedResponsesCount: 3,
          versions: [version("v2", status), version("v1", "failed")],
        })
      ).toEqual({ kind: "in_progress" });
    }
  );

  it("失敗したバージョンしか無ければ失敗。試した回数を返す", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 3,
        versions: [
          version("v3", "failed"),
          version("v2", "failed"),
          version("v1", "failed"),
        ],
      })
    ).toEqual({ kind: "failed", attempts: 3 });
  });

  it("バージョンが無く、完了したインタビューも0件なら回答なし", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 0,
        versions: [],
      })
    ).toEqual({ kind: "no_responses" });
  });

  it("バージョンが無くても、完了したインタビューがあれば作成中（分析が始まるのを待っている）", () => {
    expect(
      resolveTopicReportState({
        topicStatus: "closed",
        completedResponsesCount: 1,
        versions: [],
      })
    ).toEqual({ kind: "in_progress" });
  });
});

describe("splitTopicSummaryMarkdown", () => {
  // admin の composeTopicSummaryMarkdown と同じ組み立て方
  const compose = (overview: string, agreements: string, disagreements: string) =>
    [
      overview,
      `## ${TOPIC_SUMMARY_HEADINGS.agreements}`,
      agreements,
      `## ${TOPIC_SUMMARY_HEADINGS.disagreements}`,
      disagreements,
    ].join("\n\n");

  it("見出しの文言は admin の論点分析と同じ", () => {
    expect(TOPIC_SUMMARY_HEADINGS).toEqual({
      agreements: "立場を越えて一致している点",
      disagreements: "割れている点とその理由",
    });
  });

  it("全体像と2節に分ける。各欄の前後の空行は除く", () => {
    expect(
      splitTopicSummaryMarkdown(
        compose(
          "全体像の段落1。\n\n全体像の段落2。",
          "- 一致1\n- 一致2",
          "**論点A**: 割れている理由。"
        )
      )
    ).toEqual({
      overview: "全体像の段落1。\n\n全体像の段落2。",
      agreements: "- 一致1\n- 一致2",
      disagreements: "**論点A**: 割れている理由。",
    });
  });

  it("改行が CRLF でも分ける", () => {
    expect(
      splitTopicSummaryMarkdown(
        compose("全体像", "一致", "割れ").replace(/\n/g, "\r\n")
      )
    ).toEqual({ overview: "全体像", agreements: "一致", disagreements: "割れ" });
  });

  it.each([
    ["2節の見出しが無い（議案の形）", "全体サマリの文章だけ。"],
    [
      "一致の節が無い",
      `全体像\n\n## ${TOPIC_SUMMARY_HEADINGS.disagreements}\n\n割れ`,
    ],
    [
      "割れの節が無い",
      `全体像\n\n## ${TOPIC_SUMMARY_HEADINGS.agreements}\n\n一致`,
    ],
    [
      "順序が逆",
      `全体像\n\n## ${TOPIC_SUMMARY_HEADINGS.disagreements}\n\n割れ\n\n## ${TOPIC_SUMMARY_HEADINGS.agreements}\n\n一致`,
    ],
    [
      "同じ見出しが2つある",
      `${compose("全体像", "一致", "割れ")}\n\n## ${TOPIC_SUMMARY_HEADINGS.agreements}\n\n一致2`,
    ],
    ["全体像が空", compose("", "一致", "割れ")],
    ["一致の節が空", compose("全体像", " ", "割れ")],
    ["割れの節が空", compose("全体像", "一致", "")],
    [
      "見出しの階層が違う",
      `全体像\n\n### ${TOPIC_SUMMARY_HEADINGS.agreements}\n\n一致\n\n### ${TOPIC_SUMMARY_HEADINGS.disagreements}\n\n割れ`,
    ],
  ])("%s なら null（そのまま出す）", (_, summaryMd) => {
    expect(splitTopicSummaryMarkdown(summaryMd)).toBeNull();
  });
});
