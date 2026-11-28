import { describe, expect, it } from "vitest";
import { resolveTopicAnalysisCutoff } from "./topic-analysis-cutoff";

const CLOSED_AT = "2026-11-20T03:00:00.000Z";

describe("resolveTopicAnalysisCutoff", () => {
  it("クローズした議題は、クローズ日時が締め切り", () => {
    expect(
      resolveTopicAnalysisCutoff({ status: "closed", closed_at: CLOSED_AT })
    ).toBe(CLOSED_AT);
  });

  it.each([
    "draft",
    "open",
  ])("%s の議題は締め切りが無い（分析しない）", (status) => {
    expect(resolveTopicAnalysisCutoff({ status, closed_at: null })).toBeNull();
  });

  it("クローズ日時が無ければ、状態が closed でも締め切りは無い", () => {
    expect(
      resolveTopicAnalysisCutoff({ status: "closed", closed_at: null })
    ).toBeNull();
  });
});
