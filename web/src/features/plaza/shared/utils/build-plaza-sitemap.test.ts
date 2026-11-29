import { describe, expect, it } from "vitest";
import type { PlazaSitemapTopicRow } from "../types/plaza-topic";
import { buildPlazaSitemap, isPlazaSitemapTopic } from "./build-plaza-sitemap";

const BASE_URL = "https://example.com";
const NOW = new Date("2026-11-29T00:00:00.000Z");

function row(
  overrides: Partial<PlazaSitemapTopicRow> = {}
): PlazaSitemapTopicRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    status: "open",
    opened_at: "2026-11-28T03:00:00.000Z",
    closes_at: "2026-12-28T03:00:00.000Z",
    withdrawn_at: null,
    author_display_name: "札幌太郎",
    updated_at: "2026-11-28T04:00:00.000Z",
    ...overrides,
  };
}

describe("isPlazaSitemapTopic", () => {
  it.each(["open", "closed"])("%s の議題は載せる", (status) => {
    expect(isPlazaSitemapTopic(row({ status }))).toBe(true);
  });

  it("下書きは載せない", () => {
    expect(
      isPlazaSitemapTopic(
        row({ status: "draft", opened_at: null, closes_at: null })
      )
    ).toBe(false);
  });

  it("取り下げた議題は載せない", () => {
    expect(
      isPlazaSitemapTopic(
        row({ status: "closed", withdrawn_at: "2026-11-29T00:00:00.000Z" })
      )
    ).toBe(false);
  });

  it.each([
    null,
    "",
    "  ",
  ])("作成者の名前が無い議題（%j）は載せない（議題詳細でも 404）", (author_display_name) => {
    expect(isPlazaSitemapTopic(row({ author_display_name }))).toBe(false);
  });

  it("オープン日時・締め切りが無い議題は載せない（議題詳細でも 404）", () => {
    expect(isPlazaSitemapTopic(row({ opened_at: null }))).toBe(false);
    expect(isPlazaSitemapTopic(row({ closes_at: null }))).toBe(false);
  });
});

describe("buildPlazaSitemap", () => {
  it("広場トップとレポート一覧を、seed を付けない URL で載せる", () => {
    expect(buildPlazaSitemap(BASE_URL, [], NOW)).toEqual([
      {
        url: "https://example.com/plaza",
        lastModified: NOW,
        changeFrequency: "daily",
        priority: 0.8,
      },
      {
        url: "https://example.com/plaza/reports",
        lastModified: NOW,
        changeFrequency: "daily",
        priority: 0.7,
      },
    ]);
  });

  it("来訪者に見せる議題の詳細を、更新日時つきで載せる", () => {
    const entries = buildPlazaSitemap(
      BASE_URL,
      [
        row({ id: "00000000-0000-4000-8000-000000000001" }),
        row({
          id: "00000000-0000-4000-8000-000000000002",
          status: "closed",
          updated_at: "2026-11-20T00:00:00.000Z",
        }),
      ],
      NOW
    );

    expect(entries.slice(2)).toEqual([
      {
        url: "https://example.com/plaza/00000000-0000-4000-8000-000000000001",
        lastModified: new Date("2026-11-28T04:00:00.000Z"),
        changeFrequency: "weekly",
        priority: 0.7,
      },
      {
        url: "https://example.com/plaza/00000000-0000-4000-8000-000000000002",
        lastModified: new Date("2026-11-20T00:00:00.000Z"),
        changeFrequency: "weekly",
        priority: 0.7,
      },
    ]);
  });

  it("下書き・取り下げ済みの議題と、インタビューの画面は載せない", () => {
    const urls = buildPlazaSitemap(
      BASE_URL,
      [
        row({ id: "draft", status: "draft", opened_at: null, closes_at: null }),
        row({
          id: "withdrawn",
          status: "closed",
          withdrawn_at: "2026-11-29T00:00:00.000Z",
        }),
        row({ id: "visible" }),
      ],
      NOW
    ).map((entry) => entry.url);

    expect(urls).toEqual([
      "https://example.com/plaza",
      "https://example.com/plaza/reports",
      "https://example.com/plaza/visible",
    ]);
    expect(urls.some((url) => url.includes("/interview"))).toBe(false);
  });
});
