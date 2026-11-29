import { describe, expect, it } from "vitest";
import { plazaTopicInterviewAccess } from "./plaza-topic-interview-access";

describe("plazaTopicInterviewAccess", () => {
  it("オープン中なら受け付ける", () => {
    expect(
      plazaTopicInterviewAccess({ status: "open", withdrawn_at: null })
    ).toBe("accepting");
  });

  it("クローズ済みなら受付終了", () => {
    expect(
      plazaTopicInterviewAccess({ status: "closed", withdrawn_at: null })
    ).toBe("closed");
  });

  it("下書きは見せない", () => {
    expect(
      plazaTopicInterviewAccess({ status: "draft", withdrawn_at: null })
    ).toBe("unavailable");
  });

  it.each([
    "open",
    "closed",
  ])("取り下げ済みは、状態（%s）によらず見せない", (status) => {
    expect(
      plazaTopicInterviewAccess({
        status,
        withdrawn_at: "2026-11-20T00:00:00.000Z",
      })
    ).toBe("unavailable");
  });

  it("議題が無ければ見せない", () => {
    expect(plazaTopicInterviewAccess(null)).toBe("unavailable");
  });

  it("知らない状態は見せない", () => {
    expect(
      plazaTopicInterviewAccess({ status: "archived", withdrawn_at: null })
    ).toBe("unavailable");
  });
});
