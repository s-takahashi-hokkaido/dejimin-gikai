import { describe, expect, it } from "vitest";
import {
  formatPlazaTopicAuthor,
  parsePlazaTopicAuthorRole,
  plazaTopicAuthorAffiliation,
  plazaTopicAuthorFromSnapshot,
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

describe("plazaTopicAuthorFromSnapshot", () => {
  it("写しの列から作成者を作る。名前の前後の空白は除く", () => {
    expect(
      plazaTopicAuthorFromSnapshot({
        author_display_name: " 札幌太郎 ",
        author_role: "legislator",
        author_faction_name: "市民の会",
      })
    ).toEqual({
      displayName: "札幌太郎",
      role: "legislator",
      factionName: "市民の会",
    });
  });

  it("会派名が空なら null にする", () => {
    expect(
      plazaTopicAuthorFromSnapshot({
        author_display_name: "北海花子",
        author_role: "candidate",
        author_faction_name: "",
      })?.factionName
    ).toBeNull();
  });

  it("知らないロールは null にする", () => {
    expect(
      plazaTopicAuthorFromSnapshot({
        author_display_name: "運営",
        author_role: "admin",
        author_faction_name: null,
      })?.role
    ).toBeNull();
  });

  it("名前が無い・空白だけなら null", () => {
    const snapshot = {
      author_role: "legislator",
      author_faction_name: "市民の会",
    };
    expect(
      plazaTopicAuthorFromSnapshot({ ...snapshot, author_display_name: null })
    ).toBeNull();
    expect(
      plazaTopicAuthorFromSnapshot({ ...snapshot, author_display_name: " " })
    ).toBeNull();
  });
});
