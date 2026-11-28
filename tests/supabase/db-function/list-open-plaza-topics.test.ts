import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  cleanupTestInterviewTopic,
  createTestInterviewTopic,
  getAnonClient,
  openTopicColumns,
} from "../utils";

/**
 * list_open_plaza_topics() 関数（P5。マイグレーション 20261128120000）の引数の扱いと権限
 *
 * 並び順・重複・検索は web の結合テスト（plaza-topic-repository.integration.test.ts）で確かめる。
 */
describe("list_open_plaza_topics() 関数", () => {
  const token = `plaza-fn-${randomUUID().slice(0, 8)}`;
  const openedBefore = new Date(Date.now() + 60_000).toISOString();
  const topicIds: string[] = [];

  beforeAll(async () => {
    for (let index = 0; index < 3; index++) {
      const topic = await createTestInterviewTopic(null, {
        title: `${token} ${index}`,
        ...openTopicColumns(),
      });
      topicIds.push(topic.id);
    }
  });

  afterAll(async () => {
    for (const id of topicIds) {
      await cleanupTestInterviewTopic(id);
    }
  });

  async function list(args: { p_limit?: number; p_offset?: number }) {
    const { data, error } = await adminClient.rpc("list_open_plaza_topics", {
      p_seed: "seed",
      p_opened_before: openedBefore,
      p_keyword: token,
      ...args,
    });
    expect(error).toBeNull();
    return data ?? [];
  }

  it("件数と位置を省略すると、先頭から返す", async () => {
    const rows = await list({});

    expect(rows.map((row) => row.id).sort()).toEqual([...topicIds].sort());
    expect(rows.every((row) => row.total_count === 3)).toBe(true);
  });

  it("件数が1より小さければ1件にする", async () => {
    expect(await list({ p_limit: 0 })).toHaveLength(1);
    expect(await list({ p_limit: -5 })).toHaveLength(1);
  });

  it("負の位置は先頭として扱う", async () => {
    const fromStart = await list({ p_limit: 2 });
    const negative = await list({ p_limit: 2, p_offset: -1 });

    expect(negative.map((row) => row.id)).toEqual(
      fromStart.map((row) => row.id)
    );
  });

  it("空白だけの検索語は、絞り込まないのと同じ", async () => {
    const { data, error } = await adminClient.rpc("list_open_plaza_topics", {
      p_seed: "seed",
      p_opened_before: openedBefore,
      p_keyword: "   ",
      p_limit: 100,
    });

    expect(error).toBeNull();
    const ids = (data ?? []).map((row) => row.id);
    for (const id of topicIds) {
      expect(ids).toContain(id);
    }
  });

  // 実行できるのは service_role（web の createAdminClient）だけ
  it("anon クライアントではパーミッションエラーになる", async () => {
    const { error } = await getAnonClient().rpc("list_open_plaza_topics", {
      p_seed: "seed",
      p_opened_before: openedBefore,
    });

    expect(error).not.toBeNull();
  });
});
