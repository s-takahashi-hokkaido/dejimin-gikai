import { randomUUID } from "node:crypto";
import {
  cleanupTestInterviewTopic,
  closedTopicColumns,
  type createTestInterviewTopic,
  createTestTopicInterviewData,
  createTestTopicReportVersion,
  createTestTopicResponse,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlazaReportListRow } from "../../shared/types/plaza-topic-report";
import type { PlazaSeed } from "../../shared/utils/plaza-seed";
import { findClosedPlazaTopics } from "../repositories/plaza-topic-report-repository";
import { loadPlazaReportPage } from "./load-plaza-report-page";

/**
 * レポート一覧（/plaza/reports）を、実際の DB で確かめる（P10）
 *
 * SQL 関数 list_closed_plaza_topics が、クローズ済みで取り下げていない議題だけを seed で決まる順に返し、
 * ページを送っても同じ議題が2回出ないこと、回答数とレポートの状態を返すことを確かめる。
 * ほかのテストのデータと混ざらないよう、タイトルに入れた suffix で検索して絞る。
 */

const suffix = randomUUID().slice(0, 8);
const HOUR_MS = 60 * 60 * 1000;
const createdTopicIds: string[] = [];

/** 一覧に出る議題（クローズ済み）。seed の発行（現在の30分前）より前にクローズした */
const listedTitles: string[] = [];
const ids = {
  completed12: "",
  completed9: "",
  completed10: "",
  inProgress: "",
  fractionalCount: "",
  noResponses: "",
  failed: "",
  candidate: "",
  lateClosed: "",
};

/** seed の発行時刻。これより後にクローズした議題（lateClosed）は出ない */
const closedBefore = new Date(Date.now() - 30 * 60 * 1000);
const closedAt = new Date(Date.now() - 2 * HOUR_MS).toISOString();

const seed = (value: string): PlazaSeed => ({
  value,
  issuedAt: closedBefore,
});

async function createClosedTopic(
  key: keyof typeof ids | null,
  overrides: Parameters<typeof createTestInterviewTopic>[1] = {}
) {
  const title = `P10一覧テスト ${key ?? "other"} ${suffix}`;
  const { topic, config } = await createTestTopicInterviewData({
    ...closedTopicColumns({ closed_at: closedAt }),
    title,
    ...overrides,
  });
  createdTopicIds.push(topic.id);
  if (key) ids[key] = topic.id;
  return { topic, config, title };
}

/** 完了した回答を count 件作る（クローズより前に完了） */
async function createResponses(configId: string, count: number) {
  for (let i = 0; i < count; i++) {
    await createTestTopicResponse(configId, {
      completedAt: new Date(Date.now() - 3 * HOUR_MS).toISOString(),
    });
  }
}

beforeAll(async () => {
  // 完了したレポート（材料にした数は中間結果から読む。実際のセッションより多くても、その数を出す）
  for (const [key, sessionsCount] of [
    ["completed12", 12],
    ["completed9", 9],
    ["completed10", 10],
  ] as const) {
    const { topic, config, title } = await createClosedTopic(key);
    await createResponses(config.id, 1);
    await createTestTopicReportVersion(topic.id, {
      status: "completed",
      summaryMd: "全体サマリ",
      sessionsCount,
    });
    listedTitles.push(title);
  }

  // 完了したレポートの材料にした数が整数でない（壊れた中間結果）。数え直した数（2件）を使う
  {
    const { topic, config, title } = await createClosedTopic("fractionalCount");
    await createResponses(config.id, 2);
    await createTestTopicReportVersion(topic.id, {
      status: "completed",
      summaryMd: "全体サマリ",
      sessionsCount: 9.6,
    });
    listedTitles.push(title);
  }

  // 作成中（バージョンが無く、クローズより前に完了した回答が3件。後に完了した回答と途中の回答は数えない）
  {
    const { config, title } = await createClosedTopic("inProgress");
    await createResponses(config.id, 3);
    await createTestTopicResponse(config.id, {
      completedAt: new Date(Date.now() - 60 * 1000).toISOString(),
    });
    await createTestTopicResponse(config.id, { completedAt: null });
    listedTitles.push(title);
  }

  // 回答なし
  {
    const { title } = await createClosedTopic("noResponses");
    listedTitles.push(title);
  }

  // 失敗（自動の再実行を使い切った）
  {
    const { topic, config, title } = await createClosedTopic("failed");
    await createResponses(config.id, 2);
    for (const version of [1, 2, 3]) {
      await createTestTopicReportVersion(topic.id, {
        version,
        status: "failed",
      });
    }
    listedTitles.push(title);
  }

  // 候補者の議題
  {
    const { title } = await createClosedTopic("candidate", {
      author_display_name: "北海花子",
      author_role: "candidate",
      author_faction_name: null,
    });
    listedTitles.push(title);
  }

  // 一覧に出ない議題
  await createClosedTopic("lateClosed", {
    // seed の発行より後にクローズした
    ...closedTopicColumns({ closed_at: new Date().toISOString() }),
  });
  await createClosedTopic(null, {
    ...openTopicColumns(),
    closed_at: null,
    closed_reason: null,
    title: `P10一覧テスト open ${suffix}`,
  });
  await createClosedTopic(null, {
    ...openTopicColumns(),
    status: "draft",
    closed_at: null,
    closed_reason: null,
    opened_at: null,
    closes_at: null,
    author_display_name: null,
    author_role: null,
    author_faction_name: null,
    title: `P10一覧テスト draft ${suffix}`,
  });
  await createClosedTopic(null, {
    ...closedTopicColumns({ closed_at: closedAt }),
    title: `P10一覧テスト withdrawn ${suffix}`,
    withdrawn_at: new Date(Date.now() - HOUR_MS).toISOString(),
    withdrawn_reason: "テストのため取り下げ",
  });
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

/** suffix で絞って、limit 件ずつ最後のページまでたどる */
async function readAllPages(
  seedValue: string,
  limit: number
): Promise<PlazaReportListRow[]> {
  const rows: PlazaReportListRow[] = [];
  for (let offset = 0; ; offset += limit) {
    const page = await findClosedPlazaTopics({
      seed: seedValue,
      closedBefore,
      keyword: suffix,
      limit,
      offset,
    });
    rows.push(...page);
    if (page.length < limit) return rows;
  }
}

describe("list_closed_plaza_topics", () => {
  it("同じ seed で全ページをたどっても、同じ議題が2回出ない。件数は total_count と一致する", async () => {
    const rows = await readAllPages("seed-a", 2);
    const rowIds = rows.map((row) => row.id);

    expect(new Set(rowIds).size).toBe(rowIds.length);
    expect(rows.map((row) => row.title).sort()).toEqual(
      [...listedTitles].sort()
    );
    for (const row of rows) {
      expect(row.total_count).toBe(listedTitles.length);
    }
  });

  it("同じ seed なら何度引いても同じ順。ページを分けても1ページで引いたときと同じ順", async () => {
    const paged = (await readAllPages("seed-a", 3)).map((row) => row.id);
    const whole = (await readAllPages("seed-a", 100)).map((row) => row.id);
    const again = (await readAllPages("seed-a", 100)).map((row) => row.id);

    expect(paged).toEqual(whole);
    expect(again).toEqual(whole);
  });

  it("seed が違えば並び順が変わる", async () => {
    const orders = await Promise.all(
      ["seed-a", "seed-b", "seed-c", "seed-d"].map(async (value) =>
        (await readAllPages(value, 100)).map((row) => row.id).join(",")
      )
    );
    expect(new Set(orders).size).toBeGreaterThan(1);
  });

  it("下書き・オープン中・取り下げ済みと、seed の発行より後にクローズした議題は出ない", async () => {
    const titles = (await readAllPages("seed-a", 100)).map((row) => row.title);

    for (const excluded of ["lateClosed", "open", "draft", "withdrawn"]) {
      expect(titles).not.toContain(`P10一覧テスト ${excluded} ${suffix}`);
    }
  });

  it("seed の発行を後にずらせば、後からクローズした議題も出る", async () => {
    const rows = await findClosedPlazaTopics({
      seed: "seed-a",
      closedBefore: new Date(Date.now() + 60 * 1000),
      keyword: suffix,
      limit: 100,
      offset: 0,
    });
    expect(rows.map((row) => row.id)).toContain(ids.lateClosed);
  });

  it("回答数は、完了したレポートが材料にした数か、クローズ時点で完了した回答の数", async () => {
    const byId = new Map(
      (await readAllPages("seed-a", 100)).map((row) => [row.id, row])
    );

    expect(byId.get(ids.completed12)?.responses_count).toBe(12);
    expect(byId.get(ids.completed9)?.responses_count).toBe(9);
    expect(byId.get(ids.inProgress)?.responses_count).toBe(3);
    expect(byId.get(ids.noResponses)?.responses_count).toBe(0);
    expect(byId.get(ids.failed)?.responses_count).toBe(2);
    // 整数でない数は読まずに数え直す（議題詳細の readReportSessionsCount と同じ）
    expect(byId.get(ids.fractionalCount)?.responses_count).toBe(2);
  });

  it("レポートのバージョンの状態を、新しい順に返す", async () => {
    const byId = new Map(
      (await readAllPages("seed-a", 100)).map((row) => [row.id, row])
    );

    expect(byId.get(ids.completed12)?.report_version_statuses).toEqual([
      "completed",
    ]);
    expect(byId.get(ids.inProgress)?.report_version_statuses).toEqual([]);
    expect(byId.get(ids.failed)?.report_version_statuses).toEqual([
      "failed",
      "failed",
      "failed",
    ]);
  });

  it("検索語が無ければ、ほかのクローズ済みの議題も含めて返す（作成した議題も入る）", async () => {
    const rows = await findClosedPlazaTopics({
      seed: "seed-a",
      closedBefore,
      keyword: "",
      limit: 100,
      offset: 0,
    });
    expect(rows[0]?.total_count ?? 0).toBeGreaterThanOrEqual(
      listedTitles.length
    );
  });
});

describe("loadPlazaReportPage", () => {
  it("カードに回答数と、回答なし・回答数不足のバッジ・レポートの状態を出す", async () => {
    const page = await loadPlazaReportPage({
      seed: seed("seed-a"),
      query: suffix,
      page: 1,
    });
    const byId = new Map(page.items.map((item) => [item.id, item]));

    expect(page.total).toBe(listedTitles.length);
    expect(byId.get(ids.completed12)).toMatchObject({
      status: "completed",
      responsesCount: 12,
      badge: null,
    });
    // 9件と10件の境界
    expect(byId.get(ids.completed9)).toMatchObject({
      responsesCount: 9,
      badge: "insufficient",
    });
    expect(byId.get(ids.completed10)).toMatchObject({
      responsesCount: 10,
      badge: null,
    });
    expect(byId.get(ids.inProgress)).toMatchObject({
      status: "in_progress",
      badge: "insufficient",
    });
    expect(byId.get(ids.noResponses)).toMatchObject({
      status: "no_responses",
      responsesCount: 0,
      badge: "no_responses",
    });
    expect(byId.get(ids.failed)).toMatchObject({ status: "failed" });
  });

  it("どのカードにも作成者が出ている（候補者は会派の代わりに候補者）", async () => {
    const page = await loadPlazaReportPage({
      seed: seed("seed-a"),
      query: suffix,
      page: 1,
    });

    for (const item of page.items) {
      expect(item.author.displayName).not.toBe("");
    }
    expect(
      page.items.find((item) => item.id === ids.candidate)?.author
    ).toEqual({
      displayName: "北海花子",
      role: "candidate",
      factionName: null,
    });
  });

  it("ページを送っても同じ議題が出ず、範囲外のページは最後のページに丸める", async () => {
    const perPage = 3;
    const seen: string[] = [];
    for (let page = 1; page <= 3; page++) {
      const result = await loadPlazaReportPage({
        seed: seed("seed-b"),
        query: suffix,
        page,
        perPage,
      });
      seen.push(...result.items.map((item) => item.id));
    }
    expect(new Set(seen).size).toBe(listedTitles.length);
    expect(seen).toHaveLength(listedTitles.length);

    const beyond = await loadPlazaReportPage({
      seed: seed("seed-b"),
      query: suffix,
      page: 99,
      perPage,
    });
    expect(beyond.page).toBe(3);
    expect(beyond.items.map((item) => item.id)).toEqual(seen.slice(6));
  });
});
