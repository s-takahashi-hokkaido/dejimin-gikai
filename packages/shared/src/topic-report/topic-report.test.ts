import { describe, expect, it } from "vitest";
import {
  isTopicResponsesInsufficient,
  TOPIC_REPORT_SUFFICIENT_RESPONSES,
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
