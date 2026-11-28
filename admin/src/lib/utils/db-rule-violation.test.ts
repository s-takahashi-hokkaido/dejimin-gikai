import { describe, expect, it } from "vitest";
import { DB_RULE_VIOLATION_CODE, isDbRuleViolation } from "./db-rule-violation";

describe("isDbRuleViolation", () => {
  it("業務ルールで止めたエラー（P0001）なら true", () => {
    expect(DB_RULE_VIOLATION_CODE).toBe("P0001");
    expect(
      isDbRuleViolation({
        code: "P0001",
        message: "回答が始まった議題は削除できません",
      })
    ).toBe(true);
  });

  it("制約違反などほかのエラーは false（メッセージを利用者に見せない）", () => {
    expect(isDbRuleViolation({ code: "23514", message: "check" })).toBe(false);
    expect(isDbRuleViolation({ code: "23505", message: "unique" })).toBe(false);
    expect(isDbRuleViolation({ code: null, message: "unknown" })).toBe(false);
  });

  it("エラーが無ければ false", () => {
    expect(isDbRuleViolation(null)).toBe(false);
    expect(isDbRuleViolation(undefined)).toBe(false);
  });
});
