import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../../packages/supabase/types/supabase.types";
import {
  adminClient,
  cleanupTestBill,
  cleanupTestFaction,
  cleanupTestInterviewTopic,
  cleanupTestUser,
  closedTopicColumns,
  createTestAccount,
  createTestFaction,
  createTestInterviewData,
  createTestInterviewTopic,
  createTestUser,
  openTopicColumns,
  type TestUser,
} from "../utils";

/**
 * AIインタビュー広場の議題のオープン・クローズと、回答が始まった議題のロック（P3。マイグレーション 20261128090000）
 *
 * - オープン（open_interview_topic）は、本文・テーマ・質問がそろっているときだけ。1人1つで、同時に押しても1つだけ
 * - 回答が始まった議題は、タイトル・本文・インタビュー設定・質問を変えられず、削除もできない
 * - オープン中の議題は、テーマも質問も空にできない
 * - 質問の置き換え（replace_topic_interview_questions）は1つのトランザクションで行う
 * - オープン・クローズが、実行者付きで変更履歴に残る
 */

/** 業務ルールで止めたときの SQLSTATE（errcode を指定しない raise exception） */
const RULE_VIOLATION = "P0001";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54121";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

let faction: { id: string };
let legislator: TestUser;
let otherLegislator: TestUser;
let respondent: TestUser;
const createdTopicIds: string[] = [];

async function createTopic(
  ...args: Parameters<typeof createTestInterviewTopic>
) {
  const topic = await createTestInterviewTopic(...args);
  createdTopicIds.push(topic.id);
  return topic;
}

/** 議題にインタビュー設定（テーマつき）と質問を作る。オープンできる状態にする */
async function prepareInterview(
  topicId: string,
  { themes = ["テーマ"], questions = 2 } = {}
) {
  const { data: config, error } = await adminClient
    .from("interview_configs")
    .insert({
      interview_topic_id: topicId,
      name: "議題のインタビュー設定",
      themes: themes.length > 0 ? themes : null,
    })
    .select("id")
    .single();
  if (error || !config) {
    throw new Error(`interview_config 作成失敗: ${error?.message}`);
  }
  if (questions > 0) {
    const { error: questionError } = await adminClient
      .from("interview_questions")
      .insert(
        Array.from({ length: questions }, (_, index) => ({
          interview_config_id: config.id,
          question: `質問${index + 1}`,
          question_order: index + 1,
        }))
      );
    if (questionError) {
      throw new Error(`interview_questions 作成失敗: ${questionError.message}`);
    }
  }
  return config;
}

/** 設定に回答（セッション）を1件作る */
async function startResponse(configId: string) {
  const { error } = await adminClient.from("interview_sessions").insert({
    interview_config_id: configId,
    user_id: respondent.id,
    started_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(`interview_session 作成失敗: ${error.message}`);
  }
}

function openArgs(topicId: string, authorUserId = legislator.id) {
  const columns = openTopicColumns();
  return {
    p_topic_id: topicId,
    p_author_user_id: authorUserId,
    p_opened_at: columns.opened_at as string,
    p_closes_at: columns.closes_at as string,
    p_author_display_name: "テスト議員",
    p_author_role: "legislator",
    p_author_faction_name: "テスト会派",
  };
}

async function topicStatus(id: string) {
  const { data } = await adminClient
    .from("interview_topics")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  return data?.status ?? null;
}

async function questionTexts(configId: string) {
  const { data } = await adminClient
    .from("interview_questions")
    .select("question")
    .eq("interview_config_id", configId)
    .order("question_order");
  return (data ?? []).map((row) => row.question);
}

beforeAll(async () => {
  faction = await createTestFaction();
  legislator = await createTestAccount({
    role: "legislator",
    factionId: faction.id,
    email: `topic-lifecycle-legislator-${Date.now()}@example.com`,
  });
  otherLegislator = await createTestAccount({
    role: "legislator",
    factionId: faction.id,
    email: `topic-lifecycle-other-${Date.now()}@example.com`,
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
  await cleanupTestUser(otherLegislator.id);
  await cleanupTestUser(legislator.id);
  await cleanupTestFaction(faction.id);
});

describe("open_interview_topic: 条件がそろった自分の下書きだけをオープンする", () => {
  it("本文・テーマ・質問がそろっていればオープンし、期限と作成者の写しを書く", async () => {
    const topic = await createTopic(legislator.id);
    await prepareInterview(topic.id);
    const args = openArgs(topic.id);

    const { data, error } = await adminClient.rpc("open_interview_topic", args);
    expect(error).toBeNull();
    expect(data).toBe("opened");

    const { data: row } = await adminClient
      .from("interview_topics")
      .select(
        "status, opened_at, closes_at, author_display_name, author_role, author_faction_name"
      )
      .eq("id", topic.id)
      .single();
    expect(row).toMatchObject({
      status: "open",
      author_display_name: "テスト議員",
      author_role: "legislator",
      author_faction_name: "テスト会派",
    });
    expect(new Date(row?.closes_at ?? "").getTime()).toBe(
      new Date(args.p_closes_at).getTime()
    );
  });

  it("出馬者は会派を渡さずにオープンできる（会派は null）", async () => {
    const topic = await createTopic(legislator.id);
    await prepareInterview(topic.id);
    const { p_author_faction_name: _omitted, ...args } = openArgs(topic.id);

    const { data, error } = await adminClient.rpc("open_interview_topic", {
      ...args,
      p_author_display_name: "テスト出馬者",
      p_author_role: "candidate",
    });
    expect(error).toBeNull();
    expect(data).toBe("opened");
  });

  it.each([
    ["インタビュー設定が無い", null],
    ["テーマが無い", { themes: [], questions: 2 }],
    ["質問が無い", { themes: ["テーマ"], questions: 0 }],
  ] as const)("%s議題はオープンしない（not_ready）", async (_, interview) => {
    const topic = await createTopic(legislator.id);
    if (interview) {
      await prepareInterview(topic.id, {
        themes: [...interview.themes],
        questions: interview.questions,
      });
    }

    const { data, error } = await adminClient.rpc(
      "open_interview_topic",
      openArgs(topic.id)
    );
    expect(error).toBeNull();
    expect(data).toBe("not_ready");
    expect(await topicStatus(topic.id)).toBe("draft");
  });

  it("本文が空の議題はオープンしない（not_ready）", async () => {
    const topic = await createTopic(legislator.id, { body_md: "" });
    await prepareInterview(topic.id);

    const { data } = await adminClient.rpc(
      "open_interview_topic",
      openArgs(topic.id)
    );
    expect(data).toBe("not_ready");
  });

  it("ほかの人の議題・下書きでない議題はオープンしない（not_updated）", async () => {
    const others = await createTopic(otherLegislator.id);
    await prepareInterview(others.id);
    const closed = await createTopic(legislator.id, closedTopicColumns());

    for (const id of [others.id, closed.id]) {
      const { data, error } = await adminClient.rpc(
        "open_interview_topic",
        openArgs(id)
      );
      expect(error).toBeNull();
      expect(data).toBe("not_updated");
    }
    expect(await topicStatus(others.id)).toBe("draft");
    expect(await topicStatus(closed.id)).toBe("closed");
  });

  it("オープン中の議題があれば、2つ目はオープンしない（already_open）", async () => {
    await createTopic(legislator.id, openTopicColumns());
    const draft = await createTopic(legislator.id);
    await prepareInterview(draft.id);

    const { data } = await adminClient.rpc(
      "open_interview_topic",
      openArgs(draft.id)
    );
    expect(data).toBe("already_open");
    expect(await topicStatus(draft.id)).toBe("draft");
  });

  it("同じ作成者の2つの下書きを同時にオープンすると、1つだけがオープンになる", async () => {
    const first = await createTopic(legislator.id);
    const second = await createTopic(legislator.id);
    await prepareInterview(first.id);
    await prepareInterview(second.id);

    const results = await Promise.all(
      [first, second].map((topic) =>
        adminClient.rpc("open_interview_topic", openArgs(topic.id))
      )
    );
    for (const { error } of results) {
      expect(error).toBeNull();
    }
    expect(results.map(({ data }) => data).sort()).toEqual([
      "already_open",
      "opened",
    ]);

    const { count } = await adminClient
      .from("interview_topics")
      .select("id", { count: "exact", head: true })
      .eq("author_user_id", legislator.id)
      .eq("status", "open");
    expect(count).toBe(1);
  });

  it("同じ下書きを同時に2回オープンしても、オープンは1回だけ", async () => {
    const topic = await createTopic(legislator.id);
    await prepareInterview(topic.id);

    const results = await Promise.all(
      [0, 1].map(() =>
        adminClient.rpc("open_interview_topic", openArgs(topic.id))
      )
    );
    expect(results.map(({ data }) => data).sort()).toEqual([
      "not_updated",
      "opened",
    ]);
  });
});

describe("interview_topics: 回答が始まった議題のロック（設計思想 2-7）", () => {
  it("回答が始まる前なら、オープン中の議題のタイトル・本文を変えられ、削除もできる", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    await prepareInterview(topic.id);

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
    expect(await topicStatus(topic.id)).toBeNull();
  });

  it("回答が1件でもあれば、タイトルも本文も変えられない", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

    const { error: titleError } = await adminClient
      .from("interview_topics")
      .update({ title: "書き換えたタイトル" })
      .eq("id", topic.id);
    expect(titleError?.code).toBe(RULE_VIOLATION);
    expect(titleError?.message).toBe(
      "回答が始まった議題のタイトルと本文は変えられません"
    );

    const { error: bodyError } = await adminClient
      .from("interview_topics")
      .update({ body_md: "書き換えた本文" })
      .eq("id", topic.id);
    expect(bodyError?.code).toBe(RULE_VIOLATION);

    const { data } = await adminClient
      .from("interview_topics")
      .select("title, body_md")
      .eq("id", topic.id)
      .single();
    expect(data).toEqual({ title: topic.title, body_md: topic.body_md });
  });

  it("回答が1件でもあれば、削除できず、回答も残る", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

    const { error } = await adminClient
      .from("interview_topics")
      .delete()
      .eq("id", topic.id);
    expect(error?.code).toBe(RULE_VIOLATION);
    expect(error?.message).toBe("回答が始まった議題は削除できません");

    expect(await topicStatus(topic.id)).toBe("open");
    const { count: sessionCount } = await adminClient
      .from("interview_sessions")
      .select("id", { count: "exact", head: true })
      .eq("interview_config_id", config.id);
    expect(sessionCount).toBe(1);
  });

  it("回答が1件でもあれば、インタビュー設定も質問も変えられない", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);
    const message = "回答が始まった議題のインタビュー設定は変えられません";

    const { error: themesError } = await adminClient
      .from("interview_configs")
      .update({ themes: ["書き換えたテーマ"], estimated_duration: 20 })
      .eq("id", config.id);
    expect(themesError?.code).toBe(RULE_VIOLATION);
    expect(themesError?.message).toBe(message);

    const { error: insertError } = await adminClient
      .from("interview_questions")
      .insert({
        interview_config_id: config.id,
        question: "足した質問",
        question_order: 9,
      });
    expect(insertError?.code).toBe(RULE_VIOLATION);

    const { error: updateError } = await adminClient
      .from("interview_questions")
      .update({ question: "書き換えた質問" })
      .eq("interview_config_id", config.id);
    expect(updateError?.code).toBe(RULE_VIOLATION);

    const { error: deleteError } = await adminClient
      .from("interview_questions")
      .delete()
      .eq("interview_config_id", config.id);
    expect(deleteError?.code).toBe(RULE_VIOLATION);

    const { error: replaceError } = await adminClient.rpc(
      "replace_topic_interview_questions",
      {
        p_config_id: config.id,
        p_questions: [{ question: "置き換えた質問", question_order: 1 }],
      }
    );
    expect(replaceError?.code).toBe(RULE_VIOLATION);
    expect(replaceError?.message).toBe(message);

    expect(await questionTexts(config.id)).toEqual(["質問1", "質問2"]);
  });

  it("updated_at だけの更新は止めない", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

    const { error } = await adminClient
      .from("interview_configs")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", config.id);
    expect(error).toBeNull();
  });

  it("議案のインタビュー設定は、回答があっても変えられる（対象外）", async () => {
    const { bill, config } = await createTestInterviewData(respondent.id);
    try {
      const { error: configError } = await adminClient
        .from("interview_configs")
        .update({ themes: ["議案のテーマ"] })
        .eq("id", config.id);
      expect(configError).toBeNull();

      const { error: questionError } = await adminClient
        .from("interview_questions")
        .insert({
          interview_config_id: config.id,
          question: "議案の質問",
          question_order: 1,
        });
      expect(questionError).toBeNull();
    } finally {
      await cleanupTestBill(bill.id);
    }
  });

  it("同じ値でタイトル・本文を書いても止めない（実際に変わるときだけ確かめる）", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

    const { error } = await adminClient
      .from("interview_topics")
      .update({ title: topic.title, body_md: topic.body_md })
      .eq("id", topic.id);
    expect(error).toBeNull();
  });

  it("回答があっても、クローズと取り下げはできる", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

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

  it("回答があっても、オープン中の議題を取り下げと同時にクローズできる（P11）", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);
    const withdrawnAt = new Date().toISOString();

    const { error } = await adminClient
      .from("interview_topics")
      .update({
        status: "closed",
        closed_at: withdrawnAt,
        closed_reason: "withdrawn",
        withdrawn_at: withdrawnAt,
        withdrawn_reason: "取り下げの理由",
      })
      .eq("id", topic.id);
    expect(error).toBeNull();
  });

  it("ほかの議題の回答では止まらない", async () => {
    const answered = await createTopic(legislator.id, closedTopicColumns());
    const answeredConfig = await prepareInterview(answered.id);
    await startResponse(answeredConfig.id);
    const other = await createTopic(legislator.id);
    const otherConfig = await prepareInterview(other.id);

    const { error } = await adminClient
      .from("interview_topics")
      .update({ title: "直したタイトル" })
      .eq("id", other.id);
    expect(error).toBeNull();
    const { error: replaceError } = await adminClient.rpc(
      "replace_topic_interview_questions",
      {
        p_config_id: otherConfig.id,
        p_questions: [{ question: "直した質問", question_order: 1 }],
      }
    );
    expect(replaceError).toBeNull();
  });
});

describe("オープン中の議題は、テーマも質問も空にできない", () => {
  it("テーマを空にする更新は止める", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);

    for (const themes of [null, []]) {
      const { error } = await adminClient
        .from("interview_configs")
        .update({ themes })
        .eq("id", config.id);
      expect(error?.code).toBe(RULE_VIOLATION);
      expect(error?.message).toBe("オープン中の議題は、テーマを空にできません");
    }

    const { error: changeError } = await adminClient
      .from("interview_configs")
      .update({ themes: ["別のテーマ"] })
      .eq("id", config.id);
    expect(changeError).toBeNull();
  });

  it("質問を空に置き換えるのは止め、前の質問を残す", async () => {
    const topic = await createTopic(legislator.id, openTopicColumns());
    const config = await prepareInterview(topic.id);

    const { error } = await adminClient.rpc(
      "replace_topic_interview_questions",
      { p_config_id: config.id, p_questions: [] }
    );
    expect(error?.code).toBe(RULE_VIOLATION);
    expect(error?.message).toBe("オープン中の議題は、質問を空にできません");
    expect(await questionTexts(config.id)).toEqual(["質問1", "質問2"]);
  });

  it("下書きなら、テーマも質問も空にできる", async () => {
    const topic = await createTopic(legislator.id);
    const config = await prepareInterview(topic.id);

    const { error: themesError } = await adminClient
      .from("interview_configs")
      .update({ themes: null })
      .eq("id", config.id);
    expect(themesError).toBeNull();
    const { error: questionsError } = await adminClient.rpc(
      "replace_topic_interview_questions",
      { p_config_id: config.id, p_questions: [] }
    );
    expect(questionsError).toBeNull();
    expect(await questionTexts(config.id)).toEqual([]);
  });
});

describe("replace_topic_interview_questions: 1つのトランザクションで置き換える", () => {
  it("渡した並びに置き換え、フォローアップ指針とクイックリプライも入れる", async () => {
    const topic = await createTopic(legislator.id);
    const config = await prepareInterview(topic.id);

    const { error } = await adminClient.rpc(
      "replace_topic_interview_questions",
      {
        p_config_id: config.id,
        p_questions: [
          {
            question: "新しい質問A",
            follow_up_guide: "理由を聞く",
            quick_replies: ["はい", "いいえ"],
            question_order: 1,
          },
          {
            question: "新しい質問B",
            follow_up_guide: null,
            quick_replies: null,
            question_order: 2,
          },
        ],
      }
    );
    expect(error).toBeNull();

    const { data } = await adminClient
      .from("interview_questions")
      .select("question, follow_up_guide, quick_replies, question_order")
      .eq("interview_config_id", config.id)
      .order("question_order");
    expect(data).toEqual([
      {
        question: "新しい質問A",
        follow_up_guide: "理由を聞く",
        quick_replies: ["はい", "いいえ"],
        question_order: 1,
      },
      {
        question: "新しい質問B",
        follow_up_guide: null,
        quick_replies: null,
        question_order: 2,
      },
    ]);
  });

  it("入れ直しに失敗したら、前の質問が残る", async () => {
    const topic = await createTopic(legislator.id);
    const config = await prepareInterview(topic.id);

    // question は NOT NULL なので、2つ目の挿入で失敗する
    const { error } = await adminClient.rpc(
      "replace_topic_interview_questions",
      {
        p_config_id: config.id,
        p_questions: [
          { question: "新しい質問", question_order: 1 },
          { question: null, question_order: 2 },
        ],
      }
    );
    expect(error).not.toBeNull();
    expect(await questionTexts(config.id)).toEqual(["質問1", "質問2"]);
  });

  it("議案の設定には使えない", async () => {
    const { bill, config } = await createTestInterviewData(respondent.id);
    try {
      const { error } = await adminClient.rpc(
        "replace_topic_interview_questions",
        { p_config_id: config.id, p_questions: [] }
      );
      expect(error?.code).toBe(RULE_VIOLATION);
      expect(error?.message).toBe("議題のインタビュー設定が見つかりません");
    } finally {
      await cleanupTestBill(bill.id);
    }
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
    await prepareInterview(topic.id);

    const { data: opened } = await auditedClient.rpc(
      "open_interview_topic",
      openArgs(topic.id)
    );
    expect(opened).toBe("opened");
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

describe("クリーンアップ", () => {
  it("回答と質問がある議題も、テスト用の後片付けで消せる", async () => {
    const topic = await createTestInterviewTopic(
      legislator.id,
      openTopicColumns()
    );
    const config = await prepareInterview(topic.id);
    await startResponse(config.id);

    await cleanupTestInterviewTopic(topic.id);
    expect(await topicStatus(topic.id)).toBeNull();
  });
});
