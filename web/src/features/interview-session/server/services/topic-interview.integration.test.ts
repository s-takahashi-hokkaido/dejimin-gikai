import {
  adminClient,
  cleanupTestBill,
  cleanupTestInterviewTopic,
  cleanupTestUser,
  closedTopicColumns,
  closeTestInterviewTopic,
  createTestInterviewData,
  createTestTopicInterviewData,
  createTestUser,
  openTopicColumns,
  type TestUser,
  withdrawnTopicColumns,
} from "@test-utils/utils";
import type { LanguageModelUsage } from "ai";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site.config";
import { recordChatUsage } from "@/features/chat/server/services/cost-tracker";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import { INTERVIEW_NOT_ACCEPTING_MESSAGE } from "@/features/chat/shared/utils/user-facing-error-message";
import {
  createGenerateMock,
  createStreamMock,
} from "@/test-utils/mock-language-model";
import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { getInterviewConfigForSubject } from "@/features/interview-config/server/loaders/get-interview-config-for-subject";
import type { InterviewSession } from "../../shared/types";
import { getInterviewSubject } from "../loaders/get-interview-subject";
import { initializeInterviewChat } from "../loaders/initialize-interview-chat";
import { findInterviewMessagesBySessionId } from "../repositories/interview-session-repository";
import type { GetUserFn } from "../utils/verify-session-ownership";
import { archiveInterviewSessionCore } from "./archive-interview-session-core";
import {
  assertConfigAcceptsResponses,
  assertSessionAcceptsResponses,
} from "./assert-interview-accepts-responses";
import { completeInterviewSession } from "./complete-interview-session";
import { createInterviewSessionCore } from "./create-interview-session-core";
import { handleInterviewChatRequest } from "./handle-interview-chat-request";

/**
 * AIインタビュー広場の議題へのインタビュー（P7）を、実際の DB で確かめる
 *
 * - オープン中の議題には、議案と同じ流れで回答できる（議題の文面のプロンプト・賛否なしのレポート）
 * - クローズ済み・取り下げ済みの議題には、API（チャット・セッション作成・完了・やり直し）を直接呼んでも回答できない。
 *   画面を開いたままクローズされた場合も同じ
 * - AI の利用量の上限が、議題のインタビューにもかかる
 *
 * LLM は差し替える（ai/test の MockLanguageModelV3）。議題の設定と中身は、差し替えずに DB から読む。
 */

/**
 * 本物のフラグ（siteConfig.features.plaza）によらず、オープン中の議題の流れを確かめるために、フラグをオンとして渡す
 * （vi.mock は使わず、受付の判定に DI で渡す）。フラグがオフのときの拒否は「機能フラグ」の describe で、オフを渡して確かめる
 */
const PLAZA_ON = { plazaEnabled: true };
const PLAZA_ON_DEPS = {
  getInterviewConfig: (subject: InterviewSubjectRef) =>
    getInterviewConfigForSubject(subject, PLAZA_ON),
  getSubject: (subject: InterviewSubjectRef) =>
    getInterviewSubject(subject, PLAZA_ON),
};
/** 広場を切り戻した（フラグをオフにした）ときの拒否を確かめるために渡す */
const PLAZA_OFF = { plazaEnabled: false };

function createGetUser(userId: string): GetUserFn {
  return async () => ({ data: { user: { id: userId } }, error: null });
}

async function consumeResponseStream(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let result = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    result += decoder.decode(value, { stream: true });
  }
  return result;
}

/** onFinish（メッセージと利用量の保存）は非同期なので少し待つ */
function waitForOnFinish() {
  return new Promise((resolve) => setTimeout(resolve, 300));
}

const chatResponse = JSON.stringify({
  text: "送り迎えで困った場面について、もう少し教えてください。",
  quick_replies: null,
  question_id: null,
  topic_title: null,
  next_stage: "chat",
});

const topicSummaryResponse = JSON.stringify({
  text: "ここまでのお話をまとめました。",
  report: {
    summary: "送迎の負担を減らしたい",
    stance: null,
    role: "daily_life_affected",
    role_description: "共働きで保育園の送迎をしている",
    role_title: "子育て中の親",
    opinions: [
      {
        title: "送迎の時間が足りない",
        content: "勤務時間と保育園の時間が合わず、毎日急いでいる経験から",
        source_message_id: null,
      },
    ],
    scores: {
      total: 70,
      clarity: 80,
      specificity: 70,
      impact: 60,
      constructiveness: 60,
      reasoning: "経験にもとづく具体的な話がある",
    },
  },
  next_stage: "summary",
});

/** 議題の行（P6 の議題詳細と同じく、作成者の写しつき） */
const OPEN_TOPIC = () =>
  openTopicColumns({
    title: "子育てで困っていることは何ですか？",
    body_md: "## 背景\n\n保育園の送り迎えについて聞きたい。",
  });

describe("議題へのインタビュー（P7）", () => {
  let testUser: TestUser;
  const topicIds: string[] = [];

  async function createTopic(
    overrides = OPEN_TOPIC()
  ): Promise<Awaited<ReturnType<typeof createTestTopicInterviewData>>> {
    const data = await createTestTopicInterviewData(overrides);
    topicIds.push(data.topic.id);
    return data;
  }

  async function createSession(configId: string): Promise<InterviewSession> {
    const { data, error } = await adminClient
      .from("interview_sessions")
      .insert({
        interview_config_id: configId,
        user_id: testUser.id,
        started_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error || !data) throw new Error(`session 作成失敗: ${error?.message}`);
    return data;
  }

  async function countSessions(configId: string): Promise<number> {
    const { count } = await adminClient
      .from("interview_sessions")
      .select("id", { count: "exact", head: true })
      .eq("interview_config_id", configId);
    return count ?? 0;
  }

  beforeEach(async () => {
    testUser = await createTestUser();
  });

  afterEach(async () => {
    await adminClient
      .from("chat_usage_events")
      .delete()
      .eq("user_id", testUser.id);
    while (topicIds.length > 0) {
      const id = topicIds.pop();
      if (id) await cleanupTestInterviewTopic(id);
    }
    await cleanupTestUser(testUser.id);
  });

  describe("オープン中の議題", () => {
    it("チャットを開くと、セッションを作り、議題の文面で最初の質問を作る", async () => {
      const { topic, config } = await createTopic();
      const model = createGenerateMock(chatResponse);

      const result = await initializeInterviewChat(
        { kind: "topic", id: topic.id },
        config.id,
        { getUser: createGetUser(testUser.id), model, ...PLAZA_ON }
      );

      expect(result.session.interview_config_id).toBe(config.id);
      expect(result.session.user_id).toBe(testUser.id);
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].role).toBe("assistant");

      // LLM に渡したプロンプトは議題の文面（D3 §4）。作成者の名前・会派は渡さない（D3 §2-2）
      const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);
      expect(prompt).toContain("## 議題");
      expect(prompt).toContain(
        "作成者が来訪者に投げかけた問い: 子育てで困っていることは何ですか？"
      );
      expect(prompt).toContain("<topic_body>");
      expect(prompt).toContain(
        "「子育てで困っていることは何ですか？」についてのインタビュー"
      );
      expect(prompt).not.toContain("法案");
      expect(prompt).not.toContain("テスト議員");
      expect(prompt).not.toContain("テスト会派");

      // AI の利用量は、議題の ID で記録する
      const { data: usage } = await adminClient
        .from("chat_usage_events")
        .select("prompt_name, metadata")
        .eq("user_id", testUser.id);
      expect(usage).toHaveLength(1);
      expect(usage?.[0].prompt_name).toBe("interview-initial-question");
      expect(usage?.[0].metadata).toMatchObject({
        feature: "interview",
        interviewTopicId: topic.id,
      });
    });

    it("回答を送ると、メッセージを保存し、議題の文面で応答する", async () => {
      const { topic, config } = await createTopic();
      const session = await createSession(config.id);
      const chatModel = createStreamMock([chatResponse]);

      const response = await handleInterviewChatRequest({
        messages: [{ role: "user", content: "送り迎えが大変です" }],
        subject: { kind: "topic", id: topic.id },
        currentStage: "chat",
        deps: {
          chatModel,
          getSession: async () => session,
          getMessages: async () => [],
          ...PLAZA_ON_DEPS,
        },
      });
      expect(response.status).toBe(200);
      await consumeResponseStream(response);
      await waitForOnFinish();

      const messages = await findInterviewMessagesBySessionId(session.id);
      expect(messages.map((m) => m.role)).toEqual(["user", "assistant"]);
      expect(messages[0].content).toBe("送り迎えが大変です");

      const system = JSON.stringify(chatModel.doStreamCalls[0].prompt);
      expect(system).toContain("この議題に関する質問のみに集中してください");
      expect(system).not.toContain("法案");

      const { data: usage } = await adminClient
        .from("chat_usage_events")
        .select("prompt_name, metadata")
        .eq("user_id", testUser.id);
      expect(usage?.[0].prompt_name).toBe("interview-chat");
      expect(usage?.[0].metadata).toMatchObject({
        feature: "interview",
        interviewTopicId: topic.id,
        stage: "chat",
      });
    });

    it("要約では、賛否を null しか取れないスキーマで出力させる（D3 §5-1）", async () => {
      const { topic, config } = await createTopic();
      const session = await createSession(config.id);
      const summaryModel = createStreamMock([topicSummaryResponse]);

      const response = await handleInterviewChatRequest({
        messages: [
          { role: "assistant", content: "最初の質問です" },
          { role: "user", content: "送り迎えが大変です" },
        ],
        subject: { kind: "topic", id: topic.id },
        currentStage: "summary",
        deps: {
          summaryModel,
          getSession: async () => session,
          getMessages: async () => [],
          ...PLAZA_ON_DEPS,
        },
      });
      await consumeResponseStream(response);
      await waitForOnFinish();

      const call = summaryModel.doStreamCalls[0];
      const schema = JSON.stringify(call.responseFormat);
      expect(schema).toMatch(/"stance":\{[^}]*"type":"null"/);

      const system = JSON.stringify(call.prompt);
      expect(system).toContain("議員・候補者が投げかけた問い");
      expect(system).not.toContain("stance（賛否）");

      const messages = await findInterviewMessagesBySessionId(session.id);
      expect(messages.at(-1)?.content).toBe(topicSummaryResponse);
    });

    it("提出すると、モデルが賛否を書いてきても、賛否なし（null）で保存する", async () => {
      const { config } = await createTopic();
      const session = await createSession(config.id);
      // 構造化出力は strict ではないので、スキーマに反して賛否が入った出力を想定する
      const withStance = JSON.parse(topicSummaryResponse);
      withStance.report.stance = "for";
      await adminClient.from("interview_messages").insert({
        interview_session_id: session.id,
        role: "assistant",
        content: JSON.stringify(withStance),
      });

      const report = await completeInterviewSession({ sessionId: session.id });

      expect(report.stance).toBeNull();
      expect(report.summary).toBe("送迎の負担を減らしたい");
      expect(report.role_title).toBe("子育て中の親");
    });

    it("セッションの作成・完了・やり直しを受け付ける", async () => {
      const { config } = await createTopic();

      await expect(
        assertConfigAcceptsResponses(config.id, PLAZA_ON)
      ).resolves.toBeUndefined();
      const session = await createInterviewSessionCore({
        interviewConfigId: config.id,
        deps: { getUser: createGetUser(testUser.id), ...PLAZA_ON },
      });
      await expect(
        assertSessionAcceptsResponses(session.id, PLAZA_ON)
      ).resolves.toBeUndefined();
      await expect(
        archiveInterviewSessionCore(session.id, {
          getUser: createGetUser(testUser.id),
          ...PLAZA_ON,
        })
      ).resolves.toEqual({ success: true });
    });
  });

  describe("クローズ済みの議題（API を直接呼んだ場合）", () => {
    it("チャットの API は ChatError で拒み、メッセージを保存しない", async () => {
      const { topic, config } = await createTopic(
        closedTopicColumns({ body_md: "本文" })
      );
      const session = await createSession(config.id);
      const chatModel = createStreamMock([chatResponse]);

      await expect(
        handleInterviewChatRequest({
          messages: [{ role: "user", content: "受付後の回答" }],
          subject: { kind: "topic", id: topic.id },
          currentStage: "chat",
          deps: {
            chatModel,
            getSession: async () => session,
            getMessages: async () => [],
            ...PLAZA_ON_DEPS,
          },
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });

      expect(await findInterviewMessagesBySessionId(session.id)).toHaveLength(
        0
      );
      expect(chatModel.doStreamCalls).toHaveLength(0);
    });

    it("要約の API も拒む", async () => {
      const { topic, config } = await createTopic(
        closedTopicColumns({ body_md: "本文" })
      );
      const session = await createSession(config.id);
      const summaryModel = createStreamMock([topicSummaryResponse]);

      await expect(
        handleInterviewChatRequest({
          messages: [{ role: "user", content: "まとめてください" }],
          subject: { kind: "topic", id: topic.id },
          currentStage: "summary",
          deps: {
            summaryModel,
            getSession: async () => session,
            getMessages: async () => [],
            ...PLAZA_ON_DEPS,
          },
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      expect(summaryModel.doStreamCalls).toHaveLength(0);
    });

    it("セッションを作らない（チャットの画面の初期化も、セッション作成も）", async () => {
      const { topic, config } = await createTopic(
        closedTopicColumns({ body_md: "本文" })
      );
      const model = createGenerateMock(chatResponse);

      await expect(
        initializeInterviewChat({ kind: "topic", id: topic.id }, config.id, {
          getUser: createGetUser(testUser.id),
          model,
          ...PLAZA_ON,
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        createInterviewSessionCore({
          interviewConfigId: config.id,
          deps: { getUser: createGetUser(testUser.id), ...PLAZA_ON },
        })
      ).rejects.toBeInstanceOf(ChatError);

      expect(await countSessions(config.id)).toBe(0);
      expect(model.doGenerateCalls).toHaveLength(0);
    });

    it("完了（レポートの提出）とやり直しを拒む", async () => {
      const { config } = await createTopic(
        closedTopicColumns({ body_md: "本文" })
      );
      const session = await createSession(config.id);

      await expect(
        assertSessionAcceptsResponses(session.id, PLAZA_ON)
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        archiveInterviewSessionCore(session.id, {
          getUser: createGetUser(testUser.id),
          ...PLAZA_ON,
        })
      ).resolves.toEqual({
        success: false,
        error: INTERVIEW_NOT_ACCEPTING_MESSAGE,
      });

      const { data } = await adminClient
        .from("interview_sessions")
        .select("archived_at")
        .eq("id", session.id)
        .single();
      expect(data?.archived_at).toBeNull();
    });
  });

  describe("画面を開いたままクローズされた場合", () => {
    it("途中のセッションにも、回答の送信・再開・完了をさせない", async () => {
      const { topic, config } = await createTopic();
      const session = await createSession(config.id);

      await closeTestInterviewTopic(topic.id);

      const chatModel = createStreamMock([chatResponse]);
      await expect(
        handleInterviewChatRequest({
          messages: [{ role: "user", content: "閉じた後の回答" }],
          subject: { kind: "topic", id: topic.id },
          currentStage: "chat",
          deps: {
            chatModel,
            getSession: async () => session,
            getMessages: async () => [],
            ...PLAZA_ON_DEPS,
          },
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        initializeInterviewChat({ kind: "topic", id: topic.id }, config.id, {
          getUser: createGetUser(testUser.id),
          ...PLAZA_ON,
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        assertSessionAcceptsResponses(session.id, PLAZA_ON)
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });

      expect(await findInterviewMessagesBySessionId(session.id)).toHaveLength(
        0
      );
    });
  });

  describe("取り下げ済み・下書きの議題", () => {
    it.each([
      // オープン中に取り下げた議題（取り下げと同時にクローズしている。P11）
      ["取り下げ済み", () => withdrawnTopicColumns()],
      ["下書き", () => ({})],
    ])("%s の議題には回答できない", async (_label, columns) => {
      const { topic, config } = await createTopic(columns());

      await expect(
        handleInterviewChatRequest({
          messages: [{ role: "user", content: "回答" }],
          subject: { kind: "topic", id: topic.id },
          currentStage: "chat",
          deps: {
            chatModel: createStreamMock([chatResponse]),
            getSession: async () => null,
            getMessages: async () => [],
            ...PLAZA_ON_DEPS,
          },
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        assertConfigAcceptsResponses(config.id, PLAZA_ON)
      ).rejects.toBeInstanceOf(ChatError);
      expect(await countSessions(config.id)).toBe(0);
    });
  });

  it("AI の利用量の上限に達していれば、議題のインタビューでも LLM を呼ばない", async () => {
    const { topic, config } = await createTopic();
    const session = await createSession(config.id);
    // 全体上限（既定5USD）は他のテストと共有なので、ユーザー単位の上限（既定0.5USD）だけを超える額にする
    await recordChatUsage({
      userId: testUser.id,
      model: "gpt-4o",
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      } as LanguageModelUsage,
      costUsd: 0.6,
    });

    const chatModel = createStreamMock([chatResponse]);
    await expect(
      handleInterviewChatRequest({
        messages: [{ role: "user", content: "回答" }],
        subject: { kind: "topic", id: topic.id },
        currentStage: "chat",
        deps: {
          chatModel,
          getSession: async () => session,
          getMessages: async () => [],
          ...PLAZA_ON_DEPS,
        },
      })
    ).rejects.toMatchObject({ code: ChatErrorCode.DAILY_COST_LIMIT_REACHED });
    expect(chatModel.doStreamCalls).toHaveLength(0);

    // 最初の質問も作らない（画面は固定の開始文を出す）
    await adminClient
      .from("interview_sessions")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", session.id);
    const model = createGenerateMock(chatResponse);
    const result = await initializeInterviewChat(
      { kind: "topic", id: topic.id },
      config.id,
      { getUser: createGetUser(testUser.id), model, ...PLAZA_ON }
    );
    expect(result.messages).toHaveLength(0);
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  describe("機能フラグ", () => {
    it("広場のフラグがオフなら、オープン中の議題でも API から回答できない", async () => {
      const { topic, config } = await createTopic();
      const session = await createSession(config.id);
      const chatModel = createStreamMock([chatResponse]);

      // 広場を切り戻したとき（siteConfig.features.plaza を false にしたとき）と同じ判定になる
      await expect(
        handleInterviewChatRequest({
          messages: [{ role: "user", content: "フラグがオフのときの回答" }],
          subject: { kind: "topic", id: topic.id },
          currentStage: "chat",
          deps: {
            chatModel,
            getSession: async () => session,
            getMessages: async () => [],
            getInterviewConfig: (subject: InterviewSubjectRef) =>
              getInterviewConfigForSubject(subject, PLAZA_OFF),
            getSubject: (subject: InterviewSubjectRef) =>
              getInterviewSubject(subject, PLAZA_OFF),
          },
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        initializeInterviewChat({ kind: "topic", id: topic.id }, config.id, {
          getUser: createGetUser(testUser.id),
          ...PLAZA_OFF,
        })
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });
      await expect(
        createInterviewSessionCore({
          interviewConfigId: config.id,
          deps: { getUser: createGetUser(testUser.id), ...PLAZA_OFF },
        })
      ).rejects.toBeInstanceOf(ChatError);
      await expect(
        assertSessionAcceptsResponses(session.id, PLAZA_OFF)
      ).rejects.toMatchObject({ code: ChatErrorCode.INTERVIEW_NOT_ACCEPTING });

      expect(await findInterviewMessagesBySessionId(session.id)).toHaveLength(
        0
      );
      expect(chatModel.doStreamCalls).toHaveLength(0);
    });

    it("オプションを渡さなければ、本物のフラグ（siteConfig.features.plaza）で判定する", async () => {
      // 既定の経路（API・画面が使う）が設定を読むことを、オンでもオフでも同じテストで確かめる
      const { topic, config } = await createTopic();
      const session = await createSession(config.id);
      const ref: InterviewSubjectRef = { kind: "topic", id: topic.id };
      const configured = { plazaEnabled: siteConfig.features.plaza };
      const outcome = (promise: Promise<unknown>) =>
        promise.then(
          () => "accepted",
          (error) => (error instanceof ChatError ? error.code : String(error))
        );

      expect(await outcome(assertConfigAcceptsResponses(config.id))).toBe(
        await outcome(assertConfigAcceptsResponses(config.id, configured))
      );
      expect(await outcome(assertSessionAcceptsResponses(session.id))).toBe(
        await outcome(assertSessionAcceptsResponses(session.id, configured))
      );
      expect(await getInterviewConfigForSubject(ref)).toEqual(
        await getInterviewConfigForSubject(ref, configured)
      );
      expect(await getInterviewSubject(ref)).toEqual(
        await getInterviewSubject(ref, configured)
      );
      // オンとオフで結果が分かれる（上の比較が、フラグの値に意味のある違いを見ている）
      expect(
        await outcome(assertConfigAcceptsResponses(config.id, PLAZA_ON))
      ).not.toBe(
        await outcome(assertConfigAcceptsResponses(config.id, PLAZA_OFF))
      );
    });
  });

  it("議案のセッションは、これまでどおり受け付ける", async () => {
    const data = await createTestInterviewData(testUser.id);
    try {
      await expect(
        assertConfigAcceptsResponses(data.config.id)
      ).resolves.toBeUndefined();
      await expect(
        assertSessionAcceptsResponses(data.session.id)
      ).resolves.toBeUndefined();
    } finally {
      await cleanupTestBill(data.bill.id);
    }
  });
});
