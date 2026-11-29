import { randomUUID } from "node:crypto";
import {
  adminClient,
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestInterviewTopic,
  createTestTopicInterviewData,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPlazaTopicInterview } from "./load-plaza-topic-interview";

/**
 * 議題のインタビューの画面（/plaza/[topicId]/interview・/chat）のための読み込みを、実際の DB で確かめる（P7）
 *
 * オープン中は受付中、クローズ済みは受付終了として返し、下書き・取り下げ済み・設定の無い議題・無い議題は null（404）。
 * キャッシュを通さないので、クローズした直後から受付終了になる。
 */

const createdTopicIds: string[] = [];
const ids = {
  open: "",
  closed: "",
  draft: "",
  withdrawn: "",
  noConfig: "",
};

beforeAll(async () => {
  const suffix = randomUUID().slice(0, 8);
  const create = async (
    key: Exclude<keyof typeof ids, "noConfig">,
    columns: Parameters<typeof createTestTopicInterviewData>[0]
  ) => {
    const { topic } = await createTestTopicInterviewData({
      title: `P7読み込みテスト ${key} ${suffix}`,
      ...columns,
    });
    createdTopicIds.push(topic.id);
    ids[key] = topic.id;
  };

  await create("open", openTopicColumns());
  await create("closed", closedTopicColumns());
  await create("draft", {});
  await create(
    "withdrawn",
    openTopicColumns({
      withdrawn_at: new Date().toISOString(),
      withdrawn_reason: "テストのため取り下げ",
    })
  );
  const noConfig = await createTestInterviewTopic(null, openTopicColumns());
  createdTopicIds.push(noConfig.id);
  ids.noConfig = noConfig.id;
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("loadPlazaTopicInterview", () => {
  it("オープン中の議題は、議題・設定と受付中を返す", async () => {
    const data = await loadPlazaTopicInterview(ids.open);
    expect(data?.access).toBe("accepting");
    expect(data?.topic.id).toBe(ids.open);
    expect(data?.topic.author.displayName).toBe("テスト議員");
    expect(data?.config.interview_topic_id).toBe(ids.open);
  });

  it("クローズ済みの議題は、受付終了を返す", async () => {
    const data = await loadPlazaTopicInterview(ids.closed);
    expect(data?.access).toBe("closed");
    expect(data?.topic.status).toBe("closed");
  });

  it("クローズした直後から受付終了になる（キャッシュを通さない）", async () => {
    const { topic } = await createTestTopicInterviewData(openTopicColumns());
    createdTopicIds.push(topic.id);
    expect((await loadPlazaTopicInterview(topic.id))?.access).toBe("accepting");

    await adminClient
      .from("interview_topics")
      .update({
        status: "closed",
        closed_at: new Date().toISOString(),
        closed_reason: "manual",
      })
      .eq("id", topic.id);

    expect((await loadPlazaTopicInterview(topic.id))?.access).toBe("closed");
  });

  it.each([
    "draft",
    "withdrawn",
    "noConfig",
  ] as const)("%s の議題は null（404）", async (key) => {
    expect(await loadPlazaTopicInterview(ids[key])).toBeNull();
  });

  it("無い議題・UUID でない ID は null", async () => {
    expect(await loadPlazaTopicInterview(randomUUID())).toBeNull();
    expect(await loadPlazaTopicInterview("not-a-uuid")).toBeNull();
  });
});
