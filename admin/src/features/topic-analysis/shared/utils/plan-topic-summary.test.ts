import { describe, expect, it } from "vitest";
import {
  planTopicSummary,
  TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW,
  TOPIC_SUMMARY_NO_OPINIONS_SECTION,
  TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
} from "./plan-topic-summary";

describe("planTopicSummary", () => {
  it("意見が0件なら LLM を呼ばず、3欄とも定型の文にする", () => {
    expect(
      planTopicSummary({
        sessionsCount: 3,
        opinionsCount: 0,
        activeTopicsCount: 0,
      })
    ).toEqual({
      kind: "fixed",
      summary: {
        overview: TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW,
        agreements: TOPIC_SUMMARY_NO_OPINIONS_SECTION,
        disagreements: TOPIC_SUMMARY_NO_OPINIONS_SECTION,
      },
    });
  });

  it("意見はあるが、どの論点にも分類されなかったときも定型の文にする", () => {
    expect(
      planTopicSummary({
        sessionsCount: 5,
        opinionsCount: 12,
        activeTopicsCount: 0,
      }).kind
    ).toBe("fixed");
  });

  it("回答が1件で意見が0件なら、意見0件の扱いを優先する", () => {
    expect(
      planTopicSummary({
        sessionsCount: 1,
        opinionsCount: 0,
        activeTopicsCount: 0,
      }).kind
    ).toBe("fixed");
  });

  it("回答が1件なら、全体像だけを LLM に書かせ、2節は定型の文にする", () => {
    expect(
      planTopicSummary({
        sessionsCount: 1,
        opinionsCount: 4,
        activeTopicsCount: 2,
      })
    ).toEqual({
      kind: "overview_only",
      agreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
      disagreements: TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
    });
  });

  it.each([
    2, 9, 10, 50,
  ])("回答が %i 件なら、3欄とも LLM に書かせる", (sessionsCount) => {
    expect(
      planTopicSummary({
        sessionsCount,
        opinionsCount: sessionsCount * 2,
        activeTopicsCount: 3,
      })
    ).toEqual({ kind: "full" });
  });

  it("定型の文はどれも空ではない（2節が必ずある）", () => {
    for (const text of [
      TOPIC_SUMMARY_NO_OPINIONS_OVERVIEW,
      TOPIC_SUMMARY_NO_OPINIONS_SECTION,
      TOPIC_SUMMARY_SINGLE_RESPONSE_SECTION,
    ]) {
      expect(text.trim()).not.toBe("");
    }
  });
});
