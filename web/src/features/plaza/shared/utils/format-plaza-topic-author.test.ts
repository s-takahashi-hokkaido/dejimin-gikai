import { describe, expect, it } from "vitest";
import {
  formatPlazaTopicAuthor,
  parsePlazaTopicAuthorRole,
  plazaTopicAuthorAffiliation,
} from "./format-plaza-topic-author";

describe("formatPlazaTopicAuthor", () => {
  it("議員は「名前（会派）」", () => {
    expect(
      formatPlazaTopicAuthor({
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      })
    ).toBe("札幌太郎（市民の会）");
  });

  it("候補者は「名前（候補者）」", () => {
    expect(
      formatPlazaTopicAuthor({
        displayName: "北海花子",
        role: "candidate",
        factionName: null,
      })
    ).toBe("北海花子（候補者）");
  });

  it("候補者に会派名が入っていても「候補者」と出す", () => {
    expect(
      formatPlazaTopicAuthor({
        displayName: "北海花子",
        role: "candidate",
        factionName: "市民の会",
      })
    ).toBe("北海花子（候補者）");
  });

  it("会派の無い議員は「議員」と出す", () => {
    expect(
      formatPlazaTopicAuthor({
        displayName: "札幌太郎",
        role: "legislator",
        factionName: null,
      })
    ).toBe("札幌太郎（議員）");
  });

  it("ロールも会派も無ければ名前だけ", () => {
    expect(
      formatPlazaTopicAuthor({
        displayName: "札幌太郎",
        role: null,
        factionName: null,
      })
    ).toBe("札幌太郎");
  });
});

describe("plazaTopicAuthorAffiliation", () => {
  it("会派名を返す", () => {
    expect(
      plazaTopicAuthorAffiliation({
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      })
    ).toBe("市民の会");
  });
});

describe("parsePlazaTopicAuthorRole", () => {
  it("議員と候補者を読む", () => {
    expect(parsePlazaTopicAuthorRole("legislator")).toBe("legislator");
    expect(parsePlazaTopicAuthorRole("candidate")).toBe("candidate");
  });

  it("それ以外は null（運営者は議題を出せない）", () => {
    expect(parsePlazaTopicAuthorRole("admin")).toBeNull();
    expect(parsePlazaTopicAuthorRole(null)).toBeNull();
  });
});
