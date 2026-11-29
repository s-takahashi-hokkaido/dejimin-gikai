import { describe, expect, it } from "vitest";
import {
  buildChatLogMetadata,
  buildPublicReportMetadata,
  CHAT_LOG_DEFAULT_METADATA,
  type PublicReportMetadataInput,
} from "./build-public-report-metadata";

const SITE = {
  siteName: "デジ民議会",
  ogImageUrl: "https://example.com/ogp.png",
};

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

const ASKED_BY =
  "札幌太郎（市民の会）が出した問い「冬の暮らしで困っていること」への回答";

describe("buildPublicReportMetadata", () => {
  it("レポートが無ければ、既定のタイトルだけにする", () => {
    expect(buildPublicReportMetadata(null, SITE)).toEqual({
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
      expect(buildPublicReportMetadata(bill({ stance }), SITE)).toEqual({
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
          }),
          SITE
        )
      ).toEqual({
        title: "期待 - 法案 インタビューレポート",
        description: "法案に対するインタビューレポート",
      });
    });
  });

  describe("議題のレポート（AIインタビュー広場）", () => {
    it("説明の先頭に議題の作成者（名前と会派）を入れ、共有用の openGraph・twitter にも同じ文面を入れる", () => {
      const title = "意見 - 冬の暮らしで困っていること インタビューレポート";
      const description = `${ASKED_BY}です。歩道の除雪が遅い。`;
      expect(buildPublicReportMetadata(topic(), SITE)).toEqual({
        title,
        description,
        openGraph: {
          title,
          description,
          type: "article",
          siteName: "デジ民議会",
          images: [
            {
              url: "https://example.com/ogp.png",
              alt: "デジ民議会のOGPイメージ",
            },
          ],
        },
        twitter: {
          card: "summary_large_image",
          title,
          description,
          images: ["https://example.com/ogp.png"],
        },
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
          }),
          SITE
        ).description
      ).toBe(
        "北海花子（候補者）が出した問い「冬の暮らしで困っていること」への回答です。歩道の除雪が遅い。"
      );
    });

    it("賛否を書いてきても、タイトルは「意見」にする（議題は賛否を持たない）", () => {
      expect(
        buildPublicReportMetadata(topic({}, { stance: "for" }), SITE).title
      ).toBe("意見 - 冬の暮らしで困っていること インタビューレポート");
    });

    it("要約が無ければ、作成者のあとに既定の文面を続ける", () => {
      expect(
        buildPublicReportMetadata(topic({}, { summary: null }), SITE)
          .description
      ).toBe(
        `${ASKED_BY}です。冬の暮らしで困っていることに対するインタビューレポート`
      );
    });
  });
});

describe("buildChatLogMetadata", () => {
  it("議案と読めないレポートは、これまでの固定の文面", () => {
    expect(buildChatLogMetadata(null, SITE)).toEqual(CHAT_LOG_DEFAULT_METADATA);
    expect(buildChatLogMetadata(bill().subject, SITE)).toEqual({
      title: "会話ログ - インタビューレポート",
      description: "AIインタビューの会話ログ",
    });
  });

  it("議題の会話ログには、議題のタイトルと作成者を入れ、共有用の openGraph・twitter にも入れる", () => {
    const metadata = buildChatLogMetadata(topic().subject, SITE);
    const title = "会話ログ - 冬の暮らしで困っていること インタビューレポート";
    const description = `${ASKED_BY}の、AIインタビューの会話ログです。`;
    expect(metadata.title).toBe(title);
    expect(metadata.description).toBe(description);
    expect(metadata.openGraph).toMatchObject({ title, description });
    expect(metadata.twitter).toMatchObject({ title, description });
  });
});
