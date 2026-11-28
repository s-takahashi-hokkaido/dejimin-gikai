import { randomUUID } from "node:crypto";
import {
  cleanupTestInterviewTopic,
  createTestInterviewTopic,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  PLAZA_MAX_PAGE,
  parsePlazaPage,
} from "../../shared/utils/plaza-list-params";
import { createPlazaSeed } from "../../shared/utils/plaza-seed";
import { loadPlazaTopicPage } from "./load-plaza-topic-page";

/**
 * 広場トップの一覧の1ページ分の読み込み（ページの丸めと、カードに出す形）を、実際の DB で確かめる
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const suffix = randomUUID().slice(0, 8);
const seed = createPlazaSeed(new Date(), "0123456789abcdef");
const PER_PAGE = 3;
const createdTopicIds: string[] = [];

beforeAll(async () => {
  const openedAt = new Date(Date.now() - DAY_MS);
  for (let index = 0; index < 7; index++) {
    const topic = await createTestInterviewTopic(null, {
      title: `P5読み込みテスト${index} ${suffix}`,
      ...openTopicColumns({
        opened_at: openedAt.toISOString(),
        closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
        author_display_name: `議員${index}`,
        author_faction_name: `会派${index}`,
      }),
    });
    createdTopicIds.push(topic.id);
  }
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("loadPlazaTopicPage", () => {
  it("1ページ分の議題と、総数・総ページ数を返す", async () => {
    const page = await loadPlazaTopicPage({
      seed,
      query: suffix,
      page: 2,
      perPage: PER_PAGE,
    });

    expect(page).toMatchObject({
      total: 7,
      page: 2,
      totalPages: 3,
      from: 4,
      to: 6,
    });
    expect(page.items).toHaveLength(3);
  });

  it("どのカードにも作成者の名前と会派がある", async () => {
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        loadPlazaTopicPage({ seed, query: suffix, page, perPage: PER_PAGE })
      )
    );
    const items = pages.flatMap((page) => page.items);

    expect(items).toHaveLength(7);
    expect(new Set(items.map((item) => item.id)).size).toBe(7);
    for (const item of items) {
      expect(item.author.displayName).toMatch(/^議員\d$/);
      expect(item.author.role).toBe("legislator");
      expect(item.author.factionName).toMatch(/^会派\d$/);
      expect(item.closesAt).toEqual(expect.any(String));
    }
  });

  it("範囲外のページは最後のページに丸める", async () => {
    const page = await loadPlazaTopicPage({
      seed,
      query: suffix,
      page: 10,
      perPage: PER_PAGE,
    });

    expect(page).toMatchObject({
      total: 7,
      page: 3,
      totalPages: 3,
      from: 7,
      to: 7,
    });
    expect(page.items).toHaveLength(1);
  });

  it("SQL の integer を超えるほど大きな番号でも、エラーにせず最後のページに丸める", async () => {
    const page = parsePlazaPage("200000000");
    expect(page).toBe(PLAZA_MAX_PAGE);

    const result = await loadPlazaTopicPage({ seed, query: suffix, page });

    expect(result).toMatchObject({ total: 7, page: 1, totalPages: 1 });
    expect(result.items).toHaveLength(7);
  });

  it("一致する議題が無ければ、空の1ページ目にする", async () => {
    const page = await loadPlazaTopicPage({
      seed,
      query: `一致しない-${suffix}`,
      page: 4,
      perPage: PER_PAGE,
    });

    expect(page).toEqual({
      items: [],
      total: 0,
      page: 1,
      totalPages: 1,
      from: 0,
      to: 0,
    });
  });
});
