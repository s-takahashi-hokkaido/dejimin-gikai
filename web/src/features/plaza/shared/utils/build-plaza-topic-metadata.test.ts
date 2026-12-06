import { describe, expect, it } from "vitest";
import type { PlazaTopicDetail } from "../types/plaza-topic";
import {
  buildPlazaTopicDisclosureMetadata,
  buildPlazaTopicInterviewMetadata,
  buildPlazaTopicMetadata,
} from "./build-plaza-topic-metadata";

const SITE_NAME = "デジ民議会";
const OG_IMAGE_URL = "https://example.com/og.png";
const SITE = { siteName: SITE_NAME, ogImageUrl: OG_IMAGE_URL };

function topic(overrides: Partial<PlazaTopicDetail> = {}): PlazaTopicDetail {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "冬の除雪について",
    bodyMd: "本文",
    author: {
      displayName: "札幌太郎",
      role: "legislator",
      factionName: "市民の会",
    },
    status: "open",
    openedAt: "2026-11-28T03:00:00.000Z",
    closesAt: "2026-12-28T03:00:00.000Z",
    closedAt: null,
    ...overrides,
  };
}

describe("buildPlazaTopicMetadata", () => {
  it("タイトルに議題名と広場の名前を入れ、canonical は議題詳細の URL", () => {
    const metadata = buildPlazaTopicMetadata(topic(), SITE);

    expect(metadata.title).toBe(
      "冬の除雪について | AIインタビュー広場 | デジ民議会"
    );
    expect(metadata.alternates?.canonical).toBe(
      "/plaza/00000000-0000-4000-8000-000000000001"
    );
  });

  it("説明に作成者を入れる（議員は会派、候補者は「候補者」）", () => {
    expect(buildPlazaTopicMetadata(topic(), SITE).description).toBe(
      "札幌太郎（市民の会）が出した問いです。AIインタビューで答えられます。"
    );
    expect(
      buildPlazaTopicMetadata(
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
      "北海花子（候補者）が出した問いです。AIインタビューで答えられます。"
    );
  });

  it("クローズ済みなら、受付が終わったことを説明に書く", () => {
    const metadata = buildPlazaTopicMetadata(
      topic({ status: "closed", closedAt: "2026-12-20T03:00:00.000Z" }),
      SITE
    );

    expect(metadata.description).toBe(
      "札幌太郎（市民の会）が出した問いです。受付は終了しました。"
    );
  });

  it("議題が無ければ、見つからない旨のタイトルだけにする", () => {
    expect(buildPlazaTopicMetadata(null, SITE)).toEqual({
      title: "議題が見つかりません | デジ民議会",
    });
  });

  it("共有用の openGraph と twitter に、議題の文面・画像・サイト名を入れる", () => {
    const metadata = buildPlazaTopicMetadata(topic(), SITE);
    const title = "冬の除雪について | AIインタビュー広場 | デジ民議会";
    const description =
      "札幌太郎（市民の会）が出した問いです。AIインタビューで答えられます。";

    expect(metadata.openGraph).toEqual({
      title,
      description,
      type: "article",
      siteName: SITE_NAME,
      images: [{ url: OG_IMAGE_URL, alt: "デジ民議会のOGPイメージ" }],
    });
    expect(metadata.twitter).toEqual({
      card: "summary_large_image",
      title,
      description,
      images: [OG_IMAGE_URL],
    });
  });
});

describe("buildPlazaTopicInterviewMetadata", () => {
  it("タイトルに「AIインタビュー」と議題名を入れ、canonical はインタビューの説明ページ", () => {
    const metadata = buildPlazaTopicInterviewMetadata(topic(), SITE);
    const title =
      "AIインタビュー - 冬の除雪について | AIインタビュー広場 | デジ民議会";

    expect(metadata.title).toBe(title);
    expect(metadata.alternates?.canonical).toBe(
      "/plaza/00000000-0000-4000-8000-000000000001/interview"
    );
    expect(metadata.openGraph?.title).toBe(title);
    expect(metadata.twitter?.title).toBe(title);
  });

  it("説明・共有用の画像は議題詳細と同じ（作成者を必ず入れる）", () => {
    const detail = buildPlazaTopicMetadata(topic(), SITE);
    const metadata = buildPlazaTopicInterviewMetadata(topic(), SITE);

    expect(metadata.description).toBe(detail.description);
    expect(metadata.description).toContain("札幌太郎（市民の会）");
    expect(metadata.openGraph?.images).toEqual(detail.openGraph?.images);
  });

  it("議題が無ければ、議題詳細と同じ「見つかりません」", () => {
    expect(buildPlazaTopicInterviewMetadata(null, SITE)).toEqual(
      buildPlazaTopicMetadata(null, SITE)
    );
  });
});

describe("buildPlazaTopicDisclosureMetadata", () => {
  it("タイトルに「情報開示」と議題名を入れ、canonical は情報開示ページ", () => {
    const metadata = buildPlazaTopicDisclosureMetadata(topic(), SITE);
    const title =
      "AIインタビューに関する情報開示 - 冬の除雪について | AIインタビュー広場 | デジ民議会";

    expect(metadata.title).toBe(title);
    expect(metadata.alternates?.canonical).toBe(
      "/plaza/00000000-0000-4000-8000-000000000001/interview/disclosure"
    );
    expect(metadata.openGraph?.title).toBe(title);
    expect(metadata.twitter?.title).toBe(title);
  });

  it("説明に作成者を入れる（候補者は「候補者」）", () => {
    const expected =
      "札幌花子（候補者）が出した問いについての、AIインタビューの透明性および技術仕様に関する開示事項です。";
    const metadata = buildPlazaTopicDisclosureMetadata(
      topic({
        author: {
          displayName: "札幌花子",
          role: "candidate",
          factionName: null,
        },
      }),
      SITE
    );

    expect(metadata.description).toBe(expected);
    expect(metadata.openGraph?.description).toBe(expected);
    expect(metadata.twitter?.description).toBe(expected);
  });

  it("議題が無ければ、議題詳細と同じ「見つかりません」", () => {
    expect(buildPlazaTopicDisclosureMetadata(null, SITE)).toEqual(
      buildPlazaTopicMetadata(null, SITE)
    );
  });
});
