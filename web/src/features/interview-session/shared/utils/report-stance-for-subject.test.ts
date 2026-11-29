import { describe, expect, it } from "vitest";
import { reportStanceForSubject } from "./report-stance-for-subject";

describe("reportStanceForSubject", () => {
  it("議題のレポートの賛否は、モデルが書いてきても null にする", () => {
    expect(
      reportStanceForSubject({ summary: "要約", stance: "for" }, "topic")
    ).toEqual({ summary: "要約", stance: null });
  });

  it("議題で賛否が無ければ、そのまま返す", () => {
    const report = { summary: "要約", stance: null };
    expect(reportStanceForSubject(report, "topic")).toBe(report);
  });

  it("議案のレポートの賛否はそのまま", () => {
    const report = { summary: "要約", stance: "against" };
    expect(reportStanceForSubject(report, "bill")).toBe(report);
  });

  it("賛否の欄が無い途中のレポート（ストリーミング中）も扱える", () => {
    const partial: { summary: string; stance?: string | null } = {
      summary: "途中",
    };
    expect(reportStanceForSubject(partial, "topic")).toBe(partial);
  });
});
