import { describe, expect, it } from "vitest";
import {
  formatOpinionStance,
  UNKNOWN_OPINION_STANCE,
} from "./format-opinion-stance";

describe("formatOpinionStance", () => {
  it("属性の分類と、具体的な立場を括弧でつなぐ", () => {
    expect(formatOpinionStance("daily_life_affected", "子育て中の親")).toBe(
      "暮らしに影響（子育て中の親）"
    );
  });

  it("具体的な立場が無ければ、分類だけ", () => {
    expect(formatOpinionStance("work_related", null)).toBe("業務に関係");
    expect(formatOpinionStance("subject_expert", "  ")).toBe("専門的な有識者");
  });

  it("分類が無ければ、具体的な立場だけ", () => {
    expect(formatOpinionStance(null, "物流業者")).toBe("物流業者");
  });

  it("知らない分類は、値をそのまま出す", () => {
    expect(formatOpinionStance("unknown_role", "学生")).toBe(
      "unknown_role（学生）"
    );
  });

  it("どちらも無ければ「不明」", () => {
    expect(formatOpinionStance(null, null)).toBe(UNKNOWN_OPINION_STANCE);
    expect(formatOpinionStance(undefined, undefined)).toBe("不明");
  });
});
