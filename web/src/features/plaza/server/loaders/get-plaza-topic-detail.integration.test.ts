import { randomUUID } from "node:crypto";
import {
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestInterviewTopic,
  openTopicColumns,
  withdrawnTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlazaTopicDetail } from "./get-plaza-topic-detail";

/**
 * 議題詳細（/plaza/[topicId]）に出す議題の読み込みを、実際の DB で確かめる（P6）
 *
 * オープン中・クローズ済みの議題だけを返し、下書き・取り下げ済み・無い議題・UUID でない ID は null（404）にする。
 */

const suffix = randomUUID().slice(0, 8);
const BODY_MD = "## 背景\n\n冬の除雪の進め方について、意見を聞きたい。";
const createdTopicIds: string[] = [];
const ids: Record<
  | "open"
  | "closed"
  | "candidate"
  | "draft"
  | "withdrawnOpen"
  | "withdrawnClosed",
  string
> = {
  open: "",
  closed: "",
  candidate: "",
  draft: "",
  withdrawnOpen: "",
  withdrawnClosed: "",
};

async function createTopic(
  key: keyof typeof ids,
  overrides: Parameters<typeof createTestInterviewTopic>[1]
): Promise<void> {
  const topic = await createTestInterviewTopic(null, {
    title: `P6詳細テスト ${key} ${suffix}`,
    body_md: BODY_MD,
    ...overrides,
  });
  createdTopicIds.push(topic.id);
  ids[key] = topic.id;
}

const withdrawal = {
  withdrawn_at: new Date().toISOString(),
  withdrawn_reason: "テストのため取り下げ",
};

beforeAll(async () => {
  await createTopic(
    "open",
    openTopicColumns({
      author_display_name: "札幌太郎",
      author_faction_name: "市民の会",
    })
  );
  await createTopic("closed", closedTopicColumns());
  await createTopic(
    "candidate",
    openTopicColumns({
      author_display_name: "北海花子",
      author_role: "candidate",
      author_faction_name: null,
    })
  );
  await createTopic("draft", {});
  // オープン中に取り下げた議題は、取り下げと同時にクローズしている（P11）
  await createTopic("withdrawnOpen", withdrawnTopicColumns());
  await createTopic("withdrawnClosed", closedTopicColumns(withdrawal));
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("getPlazaTopicDetail", () => {
  it("オープン中の議題を、タイトル・本文・作成者・日時つきで返す", async () => {
    const topic = await getPlazaTopicDetail(ids.open);

    expect(topic).toMatchObject({
      id: ids.open,
      title: `P6詳細テスト open ${suffix}`,
      bodyMd: BODY_MD,
      author: {
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      },
      status: "open",
      openedAt: expect.any(String),
      closesAt: expect.any(String),
      closedAt: null,
    });
  });

  it("クローズ済みの議題も返す（レポートを出すため）", async () => {
    const topic = await getPlazaTopicDetail(ids.closed);

    expect(topic).toMatchObject({
      id: ids.closed,
      status: "closed",
      closedAt: expect.any(String),
    });
  });

  it("候補者の議題は、会派の無い作成者として返す", async () => {
    const topic = await getPlazaTopicDetail(ids.candidate);

    expect(topic?.author).toEqual({
      displayName: "北海花子",
      role: "candidate",
      factionName: null,
    });
  });

  it("下書きの議題は返さない", async () => {
    expect(await getPlazaTopicDetail(ids.draft)).toBeNull();
  });

  it("取り下げ済みの議題は、オープン中に取り下げたものも、クローズ後に取り下げたものも返さない", async () => {
    expect(await getPlazaTopicDetail(ids.withdrawnOpen)).toBeNull();
    expect(await getPlazaTopicDetail(ids.withdrawnClosed)).toBeNull();
  });

  it("無い議題は null", async () => {
    expect(await getPlazaTopicDetail(randomUUID())).toBeNull();
  });

  it("UUID の形でない ID は、DB のエラーにせず null", async () => {
    expect(await getPlazaTopicDetail("not-a-uuid")).toBeNull();
    expect(await getPlazaTopicDetail(`${ids.open}x`)).toBeNull();
  });
});
