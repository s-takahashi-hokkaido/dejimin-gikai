import { randomUUID } from "node:crypto";
import {
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestInterviewTopic,
  openTopicColumns,
  withdrawnTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlazaSeed } from "../../shared/utils/plaza-seed";
import { findOpenPlazaTopics } from "./plaza-topic-repository";

/**
 * 広場トップのランダム一覧（SQL 関数 list_open_plaza_topics）を、実際の DB で確かめる（P5 の完了条件）
 *
 * - 同じ seed で全ページをたどっても、同じ議題が2回出ない
 * - seed が違えば並び順が変わる
 * - 検索語で絞っても、ページ間で重複しない
 * - 下書き・クローズ済み・取り下げ済み・seed の発行より後にオープンした議題は出ない
 *
 * DB にはほかのテストや seed の議題もあるので、議題に付けた目印で探すか、
 * このテストで作った議題だけを取り出して比べる。
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const suffix = randomUUID().slice(0, 8);
/** 一覧に出る・出ない議題のタイトルに付ける目印（本文・作成者名・会派名で探す議題には付けない） */
const listToken = `list-${suffix}`;
/** 一覧を見始めた時刻（seed の発行時刻）。議題はこれより前にオープンしたことにする */
const issuedAt = new Date(Date.now() - HOUR_MS);
const seed = createPlazaSeed(issuedAt, "0123456789abcdef").value;

/** seed の発行より前にオープンした議題の列 */
function openedBeforeSeed(
  overrides: Parameters<typeof openTopicColumns>[0] = {}
) {
  const openedAt = new Date(issuedAt.getTime() - DAY_MS);
  return openTopicColumns({
    opened_at: openedAt.toISOString(),
    closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
    ...overrides,
  });
}

const createdTopicIds: string[] = [];
/** 一覧に出るはずの議題（タイトルに listToken を含む） */
const listedIds: string[] = [];
/** 一覧に出てはいけない議題（タイトルに listToken を含む） */
const hiddenIds: Record<string, string> = {};
let candidateTopicId = "";
let bodyOnlyTopicId = "";
let authorTopicId = "";
let factionTopicId = "";
let symbolTopicId = "";

async function createTopic(
  ...args: Parameters<typeof createTestInterviewTopic>
): Promise<string> {
  const topic = await createTestInterviewTopic(...args);
  createdTopicIds.push(topic.id);
  return topic.id;
}

/** 検索語と1ページの数を決めて、最後のページまでたどる */
async function collectAllPages({
  seedValue = seed,
  keyword,
  limit,
}: {
  seedValue?: string;
  keyword: string;
  limit: number;
}) {
  const ids: string[] = [];
  const totals = new Set<number>();
  for (let offset = 0; offset < 10_000; offset += limit) {
    const rows = await findOpenPlazaTopics({
      seed: seedValue,
      openedBefore: issuedAt,
      keyword,
      limit,
      offset,
    });
    if (rows.length === 0) break;
    expect(rows.length).toBeLessThanOrEqual(limit);
    for (const row of rows) {
      ids.push(row.id);
      totals.add(row.total_count);
    }
  }
  return { ids, totals };
}

/** このテストで作った、一覧に出るはずの議題の並び順 */
async function orderOfListed(seedValue: string): Promise<string[]> {
  const { ids } = await collectAllPages({
    seedValue,
    keyword: listToken,
    limit: 100,
  });
  return ids;
}

beforeAll(async () => {
  for (let index = 0; index < 7; index++) {
    listedIds.push(
      await createTopic(null, {
        title: `P5一覧テスト${index} ${listToken}`,
        ...openedBeforeSeed(),
      })
    );
  }

  candidateTopicId = await createTopic(null, {
    title: `候補者の議題 ${listToken}`,
    ...openedBeforeSeed({
      author_display_name: `候補者${suffix}`,
      author_role: "candidate",
      author_faction_name: null,
    }),
  });
  listedIds.push(candidateTopicId);

  // 検索の対象ごとの議題（タイトルには suffix を入れず、それぞれの欄にだけ目印を入れる）
  bodyOnlyTopicId = await createTopic(null, {
    title: "本文で探す議題",
    body_md: `本文の目印 body-${suffix} を含む`,
    ...openedBeforeSeed(),
  });
  authorTopicId = await createTopic(null, {
    title: "作成者名で探す議題",
    ...openedBeforeSeed({ author_display_name: `作成者-${suffix}` }),
  });
  factionTopicId = await createTopic(null, {
    title: "会派名で探す議題",
    ...openedBeforeSeed({ author_faction_name: `会派-${suffix}` }),
  });
  symbolTopicId = await createTopic(null, {
    title: `記号 100%_達成 ${listToken}`,
    ...openedBeforeSeed(),
  });
  listedIds.push(symbolTopicId);

  hiddenIds.draft = await createTopic(null, {
    title: `下書きの議題 ${listToken}`,
  });
  hiddenIds.closed = await createTopic(null, {
    title: `クローズ済みの議題 ${listToken}`,
    ...closedTopicColumns(),
  });
  // オープン中に取り下げた議題（取り下げと同時にクローズしている。P11）
  hiddenIds.withdrawn = await createTopic(null, {
    title: `取り下げ済みの議題 ${listToken}`,
    ...withdrawnTopicColumns({
      opened_at: new Date(issuedAt.getTime() - DAY_MS).toISOString(),
    }),
  });
  // seed の発行より後にオープンした議題
  hiddenIds.openedAfterSeed = await createTopic(null, {
    title: `あとからオープンした議題 ${listToken}`,
    ...openTopicColumns(),
  });
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("findOpenPlazaTopics（list_open_plaza_topics）", () => {
  it("同じ seed で全ページをたどっても、同じ議題が2回出ない", async () => {
    const { ids, totals } = await collectAllPages({ keyword: "", limit: 3 });

    expect(new Set(ids).size).toBe(ids.length);
    // 絞り込み後の総数は、どのページでも同じで、たどった数と一致する
    expect([...totals]).toEqual([ids.length]);
    // このテストで作った、出るはずの議題はすべて出る
    for (const id of [
      ...listedIds,
      bodyOnlyTopicId,
      authorTopicId,
      factionTopicId,
    ]) {
      expect(ids).toContain(id);
    }
  });

  it("同じ seed なら、何度引いても同じ順になる", async () => {
    expect(await orderOfListed(seed)).toEqual(await orderOfListed(seed));
  });

  it("seed が違えば並び順が変わる", async () => {
    const base = await orderOfListed(seed);
    // 発行時刻は同じで、乱数だけが違う seed
    const others = await Promise.all(
      ["1111111111111111", "2222222222222222", "3333333333333333"].map(
        (nonce) => orderOfListed(createPlazaSeed(issuedAt, nonce).value)
      )
    );

    // どの seed でも、出る議題の集合は同じ
    for (const order of others) {
      expect([...order].sort()).toEqual([...base].sort());
    }
    // 9件の並びが4つとも同じになる確率（(1/9!)^3）は無視できる
    expect(others.some((order) => order.join() !== base.join())).toBe(true);
  });

  it("検索語で絞っても、ページ間で重複しない", async () => {
    const { ids, totals } = await collectAllPages({
      keyword: listToken,
      limit: 2,
    });

    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...listedIds].sort());
    expect([...totals]).toEqual([listedIds.length]);
  });

  it("並び順は、ページを分けても1ページで引いたときと同じ", async () => {
    const { ids: paged } = await collectAllPages({
      keyword: listToken,
      limit: 3,
    });

    expect(paged).toEqual(await orderOfListed(seed));
  });

  it("下書き・クローズ済み・取り下げ済み・seed の発行より後にオープンした議題は出ない", async () => {
    const { ids } = await collectAllPages({ keyword: "", limit: 100 });

    for (const id of Object.values(hiddenIds)) {
      expect(ids).not.toContain(id);
    }
  });

  it("seed の発行より後にオープンした議題も、新しい seed なら出る", async () => {
    const rows = await findOpenPlazaTopics({
      seed,
      openedBefore: new Date(Date.now() + 60_000),
      keyword: `あとからオープンした議題 ${listToken}`,
      limit: 10,
      offset: 0,
    });

    expect(rows.map((row) => row.id)).toEqual([hiddenIds.openedAfterSeed]);
  });

  it.each([
    ["本文", () => `body-${suffix}`, () => bodyOnlyTopicId],
    ["作成者名", () => `作成者-${suffix}`, () => authorTopicId],
    ["会派名", () => `会派-${suffix}`, () => factionTopicId],
  ])("%sで探せる", async (_label, keyword, expectedId) => {
    const { ids } = await collectAllPages({ keyword: keyword(), limit: 10 });

    expect(ids).toEqual([expectedId()]);
  });

  it("大文字・小文字を区別せずに探せる", async () => {
    const { ids } = await collectAllPages({
      keyword: `BODY-${suffix.toUpperCase()}`,
      limit: 10,
    });

    expect(ids).toEqual([bodyOnlyTopicId]);
  });

  it("% と _ はワイルドカードではなく文字として扱う", async () => {
    expect(
      (await collectAllPages({ keyword: `100%_達成 ${listToken}`, limit: 10 }))
        .ids
    ).toEqual([symbolTopicId]);
    // ワイルドカードとして効くなら、ほかの議題にも一致してしまう
    expect(
      (await collectAllPages({ keyword: `%${listToken}`, limit: 10 })).ids
    ).toEqual([]);
    expect(
      (
        await collectAllPages({
          keyword: `P5一覧テスト_ ${listToken}`,
          limit: 10,
        })
      ).ids
    ).toEqual([]);
  });

  it("作成者の写しを返す（候補者は会派なし）", async () => {
    const [row] = await findOpenPlazaTopics({
      seed,
      openedBefore: issuedAt,
      keyword: `候補者の議題 ${listToken}`,
      limit: 10,
      offset: 0,
    });

    expect(row).toMatchObject({
      id: candidateTopicId,
      title: `候補者の議題 ${listToken}`,
      author_display_name: `候補者${suffix}`,
      author_role: "candidate",
      author_faction_name: null,
    });
    expect(row.closes_at).toEqual(expect.any(String));
  });

  it("位置が総数を超えると空になる", async () => {
    const rows = await findOpenPlazaTopics({
      seed,
      openedBefore: issuedAt,
      keyword: listToken,
      limit: 10,
      offset: 1000,
    });

    expect(rows).toEqual([]);
  });
});
