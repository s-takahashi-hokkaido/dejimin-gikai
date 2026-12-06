import { describe, expect, it } from "vitest";
import { buildPlazaTopicShare } from "./build-plaza-topic-share";

const topic = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "冬の除雪について",
  author: {
    displayName: "札幌太郎",
    role: "legislator" as const,
    factionName: "市民の会",
  },
};

describe("buildPlazaTopicShare", () => {
  it("共有する URL は議題詳細", () => {
    expect(
      buildPlazaTopicShare(topic, {
        origin: "https://example.com",
        hashtag: "デジ民議会",
      }).shareUrl
    ).toBe("https://example.com/plaza/00000000-0000-4000-8000-000000000001");
  });

  it("文面に作成者（名前と会派）と問いを入れ、ハッシュタグを付ける", () => {
    expect(
      buildPlazaTopicShare(topic, {
        origin: "https://example.com",
        hashtag: "デジ民議会",
      }).shareMessage
    ).toBe("札幌太郎（市民の会）が出した問い「冬の除雪について」 #デジ民議会");
  });

  it("候補者は「候補者」と出す", () => {
    expect(
      buildPlazaTopicShare(
        {
          ...topic,
          author: {
            displayName: "札幌花子",
            role: "candidate",
            factionName: null,
          },
        },
        { origin: "https://example.com", hashtag: "デジ民議会" }
      ).shareMessage
    ).toBe("札幌花子（候補者）が出した問い「冬の除雪について」 #デジ民議会");
  });

  it("ハッシュタグが空なら付けない", () => {
    expect(
      buildPlazaTopicShare(topic, {
        origin: "https://example.com",
        hashtag: "",
      }).shareMessage
    ).toBe("札幌太郎（市民の会）が出した問い「冬の除雪について」");
  });
});
