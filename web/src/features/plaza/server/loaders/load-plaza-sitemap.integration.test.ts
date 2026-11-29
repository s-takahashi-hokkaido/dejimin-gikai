import { randomUUID } from "node:crypto";
import {
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestInterviewTopic,
  openTopicColumns,
  withdrawnTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPlazaSitemap } from "./load-plaza-sitemap";

/**
 * サイトマップに載せる広場の項目を、実際の DB で確かめる（P12）
 *
 * オープン中・クローズ済みの議題の詳細だけを載せ、下書き・取り下げ済みの議題は載せない。
 * 機能フラグがオフなら何も載せない。
 */

const BASE_URL = "https://example.com";
const suffix = randomUUID().slice(0, 8);
const createdTopicIds: string[] = [];
const ids = {
  open: "",
  closed: "",
  draft: "",
  withdrawnOpen: "",
  withdrawnClosed: "",
};

async function createTopic(
  key: keyof typeof ids,
  overrides: Parameters<typeof createTestInterviewTopic>[1]
): Promise<void> {
  const topic = await createTestInterviewTopic(null, {
    title: `P12サイトマップテスト ${key} ${suffix}`,
    body_md: "## 背景\n\n本文",
    ...overrides,
  });
  createdTopicIds.push(topic.id);
  ids[key] = topic.id;
}

beforeAll(async () => {
  await createTopic("open", openTopicColumns());
  await createTopic("closed", closedTopicColumns());
  await createTopic("draft", {});
  // オープン中に取り下げた議題は、取り下げと同時にクローズしている（P11）
  await createTopic("withdrawnOpen", withdrawnTopicColumns());
  await createTopic(
    "withdrawnClosed",
    closedTopicColumns({
      withdrawn_at: new Date().toISOString(),
      withdrawn_reason: "テストのため取り下げ",
    })
  );
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("loadPlazaSitemap", () => {
  it("広場トップ・レポート一覧と、オープン中・クローズ済みの議題の詳細を載せる", async () => {
    const urls = (await loadPlazaSitemap(BASE_URL, { plazaEnabled: true })).map(
      (entry) => entry.url
    );

    expect(urls.slice(0, 2)).toEqual([
      "https://example.com/plaza",
      "https://example.com/plaza/reports",
    ]);
    expect(urls).toContain(`https://example.com/plaza/${ids.open}`);
    expect(urls).toContain(`https://example.com/plaza/${ids.closed}`);
  });

  it("下書き・取り下げ済みの議題は載せない", async () => {
    const urls = (await loadPlazaSitemap(BASE_URL, { plazaEnabled: true })).map(
      (entry) => entry.url
    );

    for (const key of ["draft", "withdrawnOpen", "withdrawnClosed"] as const) {
      expect(urls).not.toContain(`https://example.com/plaza/${ids[key]}`);
    }
  });

  it("機能フラグがオフなら、何も載せない", async () => {
    expect(await loadPlazaSitemap(BASE_URL, { plazaEnabled: false })).toEqual(
      []
    );
  });
});
