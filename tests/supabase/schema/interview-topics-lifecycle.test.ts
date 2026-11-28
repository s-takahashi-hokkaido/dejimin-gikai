import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../../packages/supabase/types/supabase.types";
import {
  adminClient,
  cleanupTestFaction,
  cleanupTestInterviewTopic,
  cleanupTestUser,
  closedTopicColumns,
  createTestAccount,
  createTestFaction,
  createTestInterviewTopic,
  createTestUser,
  openTopicColumns,
  type TestUser,
} from "../utils";

/**
 * AIインタビュー広場の議題のオープン・クローズと、回答が始まった議題のロック（P3）
 *
 * - オープンは1人1つ。同時に2回オープンしても1つしかオープンしない（部分ユニークインデックス）
 * - 回答が始まった議題は、タイトル・本文を変えられず、削除もできない（マイグレーション 20261128090000）
 * - オープン・クローズが、実行者付きで変更履歴に残る
 */

const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54121";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

let faction: { id: string };
let legislator: TestUser;
let respondent: TestUser;
const createdTopicIds: string[] = [];

async function createTopic(
  ...args: Parameters<typeof createTestInterviewTopic>
) {
  const topic = await createTestInterviewTopic(...args);
  createdTopicIds.push(topic.id);
  return topic;
}

/** 議題にインタビュー設定と、回答（セッション）を1件作る */
async function startResponse(topicId: string) {
  const { data: config, error: configError } = await adminClient
    .from("interview_configs")
    .insert({ interview_topic_id: topicId, name: "議題のインタビュー設定" })
    .select("id")
    .single();
  if (configError || !config) {
    throw new Error(`interview_config 作成失敗: ${configError?.message}`);
  }
  const { error: sessionError } = await adminClient
    .from("interview_sessions")
    .insert({
      interview_config_id: config.id,
      user_id: respondent.id,
      started_at: new Date().toISOString(),
    });
  if (sessionError) {
    throw new Error(`interview_session 作成失敗: ${sessionError.message}`);
  }
  return config;
}

async function countTopics(id: string) {
  const { count } = await adminClient
    .from("interview_topics")
    .select("id", { count: "exact", head: true })
    .eq("id", id);
  return count;
}

beforeAll(async () => {
  faction = await createTestFaction();
  legislator = await createTestAccount({
    role: "legislator",
    factionId: faction.id,
    email: `topic-lifecycle-legislator-${Date.now()}@example.com`,
  });
  respondent = await createTestUser(
    `topic-lifecycle-respondent-${Date.now()}@example.com`
  );
});

afterEach(async () => {
  while (createdTopicIds.length > 0) {
    const id = createdTopicIds.pop();
    if (id) await cleanupTestInterviewTopic(id);
  }
});

afterAll(async () => {
  await cleanupTestUser(respondent.id);
  await cleanupTestUser(legislator.id);
  await cleanupTestFaction(faction.id);
});

describe("interview_topics: 同時にオープンしても1つだけ", () => {
  it("同じ作成者の2つの下書きを同時にオープンすると、1つだけがオープンになる", async () => {
    const first = await createTopic(legislator.id);
    const second = await createTopic(legislator.id);

    const results = await Promise.all(
      [first, second].map((topic) =>
        adminClient
          .from("interview_topics")
          .update(openTopicColumns())
          .eq("id", topic.id)
          .eq("status", "draft")
          .select("id")
      )
    );

    const opened = results.filter(
      ({ error, data }) => !error && (data ?? []).length === 1
    );
    const rejected = results.filter(({ error }) => error);
    expect(opened).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].error?.code).toBe(UNIQUE_VIOLATION);

    const { count } = await adminClient
      .from("interview_topics")
      .select("id", { count: "exact", head: true })
      .eq("author_user_id", legislator.id)
      .eq("status", "open");
    expect(count).toBe(1);
  });

  it("同じ下書きを同時に2回オープンしても、書き込みは1回だけ（2回目は状態の条件で当たらない）", async () => {
    const topic = await createTopic(legislator.id);

    const results = await Promise.all(
      [0, 1].map(() =>
        adminClient
          .from("interview_topics")
          .update(openTopicColumns())
          .eq("id", topic.id)
          .eq("status", "draft")
          .select("id")
      )
    );

    for (const { error } of results) {
      expect(error).toBeNull();
    }
    const updatedRows = results.reduce(
      (sum, { data }) => sum + (data ?? []).length,
      0
    );
    expect(updatedRows).toBe(1);
  });
});

describe("interview_topics: 回答が始まった議題のロック（設計思想 2-7）", () => {
  it("回答が始まる前なら、オープン中の議題のタイトル・本文を変えられ、削除もできる", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    // 設定はあるが、回答（セッション）はまだ無い
    await adminClient
      .from("interview_configs")
      .insert({ interview_topic_id: topic.id, name: "議題のインタビュー設定" });

    const { error: updateError } = await adminClient
      .from("interview_topics")
      .update({ title: "直したタイトル", body_md: "直した本文" })
      .eq("id", topic.id);
    expect(updateError).toBeNull();

    const { error: deleteError } = await adminClient
      .from("interview_topics")
      .delete()
      .eq("id", topic.id);
    expect(deleteError).toBeNull();
    expect(await countTopics(topic.id)).toBe(0);
  });

  it("回答が1件でもあれば、タイトルも本文も変えられない", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    await startResponse(topic.id);

    const { error: titleError } = await adminClient
      .from("interview_topics")
      .update({ title: "書き換えたタイトル" })
      .eq("id", topic.id);
    expect(titleError?.code).toBe(CHECK_VIOLATION);
    expect(titleError?.message).toBe(
      "回答が始まった議題のタイトルと本文は変えられません"
    );

    const { error: bodyError } = await adminClient
      .from("interview_topics")
      .update({ body_md: "書き換えた本文" })
      .eq("id", topic.id);
    expect(bodyError?.code).toBe(CHECK_VIOLATION);

    const { data } = await adminClient
      .from("interview_topics")
      .select("title, body_md")
      .eq("id", topic.id)
      .single();
    expect(data).toEqual({ title: topic.title, body_md: topic.body_md });
  });

  it("回答が1件でもあれば、削除できず、回答も残る", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await startResponse(topic.id);

    const { error } = await adminClient
      .from("interview_topics")
      .delete()
      .eq("id", topic.id);
    expect(error?.code).toBe(CHECK_VIOLATION);
    expect(error?.message).toBe("回答が始まった議題は削除できません");

    expect(await countTopics(topic.id)).toBe(1);
    const { count: sessionCount } = await adminClient
      .from("interview_sessions")
      .select("id", { count: "exact", head: true })
      .eq("interview_config_id", config.id);
    expect(sessionCount).toBe(1);
  });

  it("同じ値でタイトル・本文を書いても止めない（実際に変わるときだけ確かめる）", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    await startResponse(topic.id);

    const { error } = await adminClient
      .from("interview_topics")
      .update({ title: topic.title, body_md: topic.body_md })
      .eq("id", topic.id);
    expect(error).toBeNull();
  });

  it("回答があっても、クローズと取り下げはできる", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    await startResponse(topic.id);

    const { error: closeError } = await adminClient
      .from("interview_topics")
      .update({
        status: "closed",
        closed_at: new Date(Date.now() + 1000).toISOString(),
        closed_reason: "manual",
      })
      .eq("id", topic.id);
    expect(closeError).toBeNull();

    const { error: withdrawError } = await adminClient
      .from("interview_topics")
      .update({
        withdrawn_at: new Date().toISOString(),
        withdrawn_reason: "取り下げの理由",
      })
      .eq("id", topic.id);
    expect(withdrawError).toBeNull();
  });

  it("ほかの議題の回答では止まらない", async () => {
    const answered = await createTopic(legislator.id, closedTopicColumns());
    await startResponse(answered.id);
    const other = await createTopic(legislator.id);

    const { error } = await adminClient
      .from("interview_topics")
      .update({ title: "直したタイトル" })
      .eq("id", other.id);
    expect(error).toBeNull();
  });
});

describe("interview_topics: オープン・クローズの変更履歴", () => {
  it("オープンとクローズを、実行者と状態の変化つきで記録する", async () => {
    const auditedClient = createClient<Database>(
      SUPABASE_URL,
      SERVICE_ROLE_KEY,
      {
        global: {
          headers: {
            "x-audit-actor": Buffer.from(
              JSON.stringify({
                id: legislator.id,
                email: legislator.email,
                role: "legislator",
                factionId: faction.id,
              }),
              "utf8"
            ).toString("base64"),
          },
        },
      }
    );
    const topic = await createTopic(legislator.id);

    const { error: openError } = await auditedClient
      .from("interview_topics")
      .update(openTopicColumns())
      .eq("id", topic.id);
    expect(openError).toBeNull();
    const { error: closeError } = await auditedClient
      .from("interview_topics")
      .update({
        status: "closed",
        closed_at: new Date(Date.now() + 1000).toISOString(),
        closed_reason: "manual",
      })
      .eq("id", topic.id);
    expect(closeError).toBeNull();

    const { data: logs, error } = await adminClient
      .from("admin_audit_logs")
      .select("action, actor_user_id, before_data, after_data")
      .eq("target_table", "interview_topics")
      .eq("target_id", topic.id)
      .eq("action", "interview_topics.update")
      .order("created_at", { ascending: true });
    expect(error).toBeNull();
    expect(
      (logs ?? []).map((log) => ({
        actor: log.actor_user_id,
        from: (log.before_data as { status: string }).status,
        to: (log.after_data as { status: string }).status,
      }))
    ).toEqual([
      { actor: legislator.id, from: "draft", to: "open" },
      { actor: legislator.id, from: "open", to: "closed" },
    ]);
  });
});
