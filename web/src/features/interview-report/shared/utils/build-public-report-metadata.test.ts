import { describe, expect, it } from "vitest";
import {
  buildPublicReportMetadata,
  type PublicReportMetadataInput,
} from "./build-public-report-metadata";

function bill(
  overrides: Partial<PublicReportMetadataInput> = {}
): PublicReportMetadataInput {
  return {
    subject: { kind: "bill", title: "除雪条例の改正", author: null },
    stance: "for",
    summary: "除雪の回数を増やしてほしい。",
    ...overrides,
  };
}

function topic(
  overrides: Partial<PublicReportMetadataInput["subject"]> = {},
  report: Partial<Omit<PublicReportMetadataInput, "subject">> = {}
): PublicReportMetadataInput {
  return {
    subject: {
      kind: "topic",
      title: "冬の暮らしで困っていること",
      author: {
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      },
      ...overrides,
    },
    stance: null,
    summary: "歩道の除雪が遅い。",
    ...report,
  };
}

describe("buildPublicReportMetadata", () => {
  it("レポートが無ければ、既定のタイトルだけにする", () => {
    expect(buildPublicReportMetadata(null)).toEqual({
      title: "インタビューレポート",
    });
  });

  describe("議案のレポート（これまでと同じ）", () => {
    it.each([
      ["for", "期待"],
      ["against", "懸念"],
      ["neutral", "意見"],
      [null, "意見"],
    ])("賛否 %s はタイトルに「%s」と出す", (stance, label) => {
      expect(buildPublicReportMetadata(bill({ stance }))).toEqual({
        title: `${label} - 除雪条例の改正 インタビューレポート`,
        description: "除雪の回数を増やしてほしい。",
      });
    });

    it("タイトルと要約が無ければ、既定の文面にする", () => {
      expect(
        buildPublicReportMetadata(
          bill({
            subject: { kind: "bill", title: "", author: null },
            summary: null,
          })
        )
      ).toEqual({
        title: "期待 - 法案 インタビューレポート",
        description: "法案に対するインタビューレポート",
      });
    });
  });

  describe("議題のレポート（AIインタビュー広場）", () => {
    it("説明の先頭に、議題の作成者（名前と会派）を入れる", () => {
      expect(buildPublicReportMetadata(topic())).toEqual({
        title: "意見 - 冬の暮らしで困っていること インタビューレポート",
        description:
          "札幌太郎（市民の会）が出した問い「冬の暮らしで困っていること」への回答です。歩道の除雪が遅い。",
      });
    });

    it("候補者は「候補者」と出す", () => {
      expect(
        buildPublicReportMetadata(
          topic({
            author: {
              displayName: "北海花子",
              role: "candidate",
              factionName: null,
            },
          })
        ).description
      ).toBe(
        "北海花子（候補者）が出した問い「冬の暮らしで困っていること」への回答です。歩道の除雪が遅い。"
      );
    });

    it("賛否を書いてきても、タイトルは「意見」にする（議題は賛否を持たない）", () => {
      expect(
        buildPublicReportMetadata(topic({}, { stance: "for" })).title
      ).toBe("意見 - 冬の暮らしで困っていること インタビューレポート");
    });

    it("要約が無ければ、作成者のあとに既定の文面を続ける", () => {
      expect(
        buildPublicReportMetadata(topic({}, { summary: null })).description
      ).toBe(
        "札幌太郎（市民の会）が出した問い「冬の暮らしで困っていること」への回答です。冬の暮らしで困っていることに対するインタビューレポート"
      );
    });
  });
});
