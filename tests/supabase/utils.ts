import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../packages/supabase/types/supabase.types";

// ── 環境変数（ローカルSupabaseの既定値をデフォルトに） ──
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54121";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

// ── クライアント ──
/** service_role 権限のクライアント（RLS バイパス） */
export const adminClient = createClient<Database>(
  SUPABASE_URL,
  SERVICE_ROLE_KEY
);

/** anon 権限のクライアント（RLS 適用） */
export function getAnonClient() {
  return createClient<Database>(SUPABASE_URL, ANON_KEY);
}

/** 認証済みクライアントを取得 */
export async function getAuthenticatedClient(email: string, password: string) {
  const client = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const { error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw new Error(`サインイン失敗: ${error.message}`);
  return client;
}

// ── テストユーザー管理 ──
/**
 * テスト用アカウントのメールアドレス
 *
 * CI は web と admin の結合テストを並行して流し、同じローカルの Supabase にアカウントを作る。
 * 時刻（ミリ秒）だけで作ると、同じミリ秒に作った2つが同じアドレスになり、
 * 後から作った方が「Database error creating new user」で失敗する。UUID を足して重ならないようにする。
 */
function uniqueTestEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomUUID()}@example.com`;
}

export type TestUser = {
  id: string;
  email: string;
  password: string;
};

/** admin 権限を持つテストユーザーを作成（利用資格の正は admin_profiles） */
export async function createTestAdminUser(
  email = uniqueTestEmail("test-admin"),
  password = "test-password-123"
): Promise<TestUser> {
  return createTestAccount({ role: "admin", email, password });
}

/** 管理画面のアカウント（Auth ユーザーと admin_profiles の行）を作成 */
export async function createTestAccount({
  role,
  factionId = null,
  email = uniqueTestEmail(`test-${role}`),
  password = "test-password-123",
  displayName = email,
}: {
  role: "admin" | "legislator" | "candidate";
  factionId?: string | null;
  email?: string;
  password?: string;
  displayName?: string;
}): Promise<TestUser> {
  const user = await createTestUser(email, password);
  const { error } = await adminClient.from("admin_profiles").insert({
    user_id: user.id,
    role,
    faction_id: factionId,
    display_name: displayName,
  });
  if (error) {
    await cleanupTestUser(user.id);
    throw new Error(`admin_profiles 作成失敗: ${error.message}`);
  }
  return user;
}

/** 一般テストユーザーを作成 */
export async function createTestUser(
  email = uniqueTestEmail("test-user"),
  password = "test-password-123"
): Promise<TestUser> {
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw new Error(`ユーザー作成失敗: ${error.message}`);
  return { id: data.user.id, email, password };
}

/** テストユーザーを削除 */
export async function cleanupTestUser(userId: string): Promise<void> {
  const { error } = await adminClient.auth.admin.deleteUser(userId);
  if (error) {
    console.warn(`ユーザー ${userId} の削除失敗: ${error.message}`);
  }
}

// ── テストデータ作成ヘルパー ──
/** テスト用 council_session を作成 */
export async function createTestCouncilSession(
  overrides: Partial<{
    name: string;
    start_date: string;
    end_date: string;
    slug: string;
    is_active: boolean;
  }> = {}
) {
  const defaults = {
    name: `テスト定例会 ${Date.now()}`,
    start_date: "2025-01-01",
    end_date: "2025-06-30",
    slug: `test-session-${Date.now()}`,
    is_active: false,
    ...overrides,
  };
  const { data, error } = await adminClient
    .from("council_sessions")
    .insert(defaults)
    .select()
    .single();
  if (error) throw new Error(`council_session 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 council_session を削除 */
export async function cleanupTestCouncilSession(
  sessionId: string
): Promise<void> {
  await adminClient.from("council_sessions").delete().eq("id", sessionId);
}

/** テスト用 faction を作成 */
export async function createTestFaction() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { data, error } = await adminClient
    .from("factions")
    .insert({
      name: `テスト会派-${suffix}`,
      display_name: `テスト会派（正式名称）-${suffix}`,
    })
    .select()
    .single();
  if (error) throw new Error(`faction 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 faction を削除 */
export async function cleanupTestFaction(factionId: string): Promise<void> {
  await adminClient.from("factions").delete().eq("id", factionId);
}

/** @deprecated createTestCouncilSession を使用してください */
export const createTestDietSession = createTestCouncilSession;
/** @deprecated cleanupTestCouncilSession を使用してください */
export const cleanupTestDietSession = cleanupTestCouncilSession;

/** テスト用 bill を作成 */
export async function createTestBill(
  overrides: Partial<{
    name: string;
    status:
      | "preparing"
      | "submitted"
      | "in_committee"
      | "plenary_session"
      | "approved"
      | "rejected";
    publish_status: "draft" | "published" | "coming_soon";
    council_session_id: string;
    is_featured: boolean;
    published_at: string;
    bill_number: string;
  }> = {}
) {
  const defaults = {
    name: `テスト議案 ${Date.now()}`,
    status: "submitted" as const,
    publish_status: "draft" as const,
    ...overrides,
  };
  const { data, error } = await adminClient
    .from("bills")
    .insert(defaults)
    .select()
    .single();
  if (error) throw new Error(`bill 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 bill を削除（CASCADE で関連データも削除） */
export async function cleanupTestBill(billId: string): Promise<void> {
  await adminClient.from("bills").delete().eq("id", billId);
}

/**
 * テスト用インタビューデータを一括作成
 * bill → interview_config → interview_session の階層
 */
export async function createTestInterviewData(userId: string) {
  const bill = await createTestBill();

  const { data: config, error: configError } = await adminClient
    .from("interview_configs")
    .insert({
      bill_id: bill.id,
      status: "public",
      name: `テスト設定 ${Date.now()}`,
    })
    .select()
    .single();
  if (configError || !config)
    throw new Error(`interview_config 作成失敗: ${configError?.message}`);

  const { data: session, error: sessionError } = await adminClient
    .from("interview_sessions")
    .insert({
      interview_config_id: config.id,
      user_id: userId,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (sessionError || !session)
    throw new Error(`interview_session 作成失敗: ${sessionError?.message}`);

  return { bill, config, session };
}

/** テスト用 bill_contents を作成 */
export async function createTestBillContent(
  billId: string,
  overrides: Partial<{
    difficulty_level: "normal" | "hard";
    title: string;
    summary: string;
    content: string;
  }> = {}
) {
  const defaults = {
    bill_id: billId,
    difficulty_level: "normal" as const,
    title: `テスト議案タイトル ${Date.now()}`,
    summary: `テスト議案サマリー ${Date.now()}`,
    content: `# テスト議案コンテンツ ${Date.now()}`,
    ...overrides,
  };
  const { data, error } = await adminClient
    .from("bill_contents")
    .insert(defaults)
    .select()
    .single();
  if (error) throw new Error(`bill_contents 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 tag を作成 */
export async function createTestTag(
  overrides: Partial<{
    label: string;
    description: string;
    featured_priority: number;
  }> = {}
) {
  const defaults = {
    label: `テストタグ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...overrides,
  };
  const { data, error } = await adminClient
    .from("tags")
    .insert(defaults)
    .select()
    .single();
  if (error) throw new Error(`tag 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 tag を削除 */
export async function cleanupTestTag(tagId: string): Promise<void> {
  await adminClient.from("tags").delete().eq("id", tagId);
}

/** テスト用 bills_tags を作成 */
export async function createTestBillTag(billId: string, tagId: string) {
  const { data, error } = await adminClient
    .from("bills_tags")
    .insert({ bill_id: billId, tag_id: tagId })
    .select()
    .single();
  if (error) throw new Error(`bills_tags 作成失敗: ${error.message}`);
  return data;
}

/** テスト用 mirai_stances を作成
 * 川崎市議会DBにはmirai_stancesテーブルが存在しないためモックを返す
 */
export async function createTestMiraiStance(
  billId: string,
  overrides: Partial<{
    type: "for" | "against" | "neutral";
    comment: string;
  }> = {}
): Promise<{
  id: string;
  bill_id: string;
  type: "for" | "against" | "neutral";
  comment: string;
  created_at: string;
  updated_at: string;
}> {
  const now = new Date().toISOString();
  return {
    id: `mock-mirai-stance-${Date.now()}`,
    bill_id: billId,
    type: overrides.type ?? "for",
    comment: overrides.comment ?? "テストコメント",
    created_at: now,
    updated_at: now,
  };
}

/** テスト用 preview_tokens を作成 */
export async function createTestPreviewToken(
  billId: string,
  overrides: Partial<{
    token: string;
    expires_at: string;
  }> = {}
) {
  const defaults = {
    bill_id: billId,
    token: `test-token-${Date.now()}`,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
  const { data, error } = await adminClient
    .from("preview_tokens")
    .insert(defaults)
    .select()
    .single();
  if (error) throw new Error(`preview_tokens 作成失敗: ${error.message}`);
  return data;
}

/** テスト用インタビューメッセージを作成 */
export async function createTestInterviewMessages(
  sessionId: string,
  count: number
) {
  const messages = Array.from({ length: count }, (_, i) => ({
    interview_session_id: sessionId,
    role: (i % 2 === 0 ? "assistant" : "user") as "assistant" | "user",
    content: `テストメッセージ ${i + 1}`,
  }));

  const { data, error } = await adminClient
    .from("interview_messages")
    .insert(messages)
    .select();
  if (error) throw new Error(`interview_messages 作成失敗: ${error.message}`);
  return data;
}

type InterviewTopicInsert =
  Database["public"]["Tables"]["interview_topics"]["Insert"];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * オープン状態の議題に必要な列（日時と作成者の写し）
 * 期限はオープンから30日後（機能設計 §6-4 の設定値）
 */
export function openTopicColumns(
  overrides: Partial<InterviewTopicInsert> = {}
): Partial<InterviewTopicInsert> {
  const openedAt = new Date();
  return {
    status: "open",
    opened_at: openedAt.toISOString(),
    closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
    author_display_name: "テスト議員",
    author_role: "legislator",
    author_faction_name: "テスト会派",
    ...overrides,
  };
}

/** クローズ状態の議題に必要な列（日時と作成者の写し） */
export function closedTopicColumns(
  overrides: Partial<InterviewTopicInsert> = {}
): Partial<InterviewTopicInsert> {
  const openedAt = new Date(Date.now() - 10 * DAY_MS);
  return {
    ...openTopicColumns({
      opened_at: openedAt.toISOString(),
      closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
    }),
    status: "closed",
    closed_at: new Date().toISOString(),
    closed_reason: "manual",
    ...overrides,
  };
}

/**
 * オープン中に運営者が取り下げた議題に必要な列（P11）
 *
 * 取り下げた議題は必ずクローズ済みで、オープン中に取り下げたときは、取り下げた日時に closed_reason: withdrawn でクローズしている
 * （DB の CHECK 制約 interview_topics_withdrawal_requires_closed・interview_topics_withdrawn_close_matches_withdrawal）。
 * クローズ済みの議題を取り下げた形は、closedTopicColumns に withdrawn_at と withdrawn_reason を足して作る。
 */
export function withdrawnTopicColumns(
  overrides: Partial<InterviewTopicInsert> = {}
): Partial<InterviewTopicInsert> {
  const withdrawnAt = new Date().toISOString();
  return closedTopicColumns({
    closed_at: withdrawnAt,
    closed_reason: "withdrawn",
    withdrawn_at: withdrawnAt,
    withdrawn_reason: "テストのため取り下げ",
    ...overrides,
  });
}

/** テスト用 interview_topic を作成（既定は下書き） */
export async function createTestInterviewTopic(
  authorUserId: string | null,
  overrides: Partial<InterviewTopicInsert> = {}
) {
  const { data, error } = await adminClient
    .from("interview_topics")
    .insert({
      author_user_id: authorUserId,
      title: `テスト議題 ${Date.now()}`,
      body_md: "テスト議題の本文",
      ...overrides,
    })
    .select()
    .single();
  if (error) throw new Error(`interview_topic 作成失敗: ${error.message}`);
  return data;
}

/**
 * テスト用 interview_topic を削除（CASCADE でインタビュー設定・論点分析も削除）
 *
 * 回答（セッション）がある議題は DB のトリガーで削除できないので、先にセッションを消す。
 */
export async function cleanupTestInterviewTopic(
  topicId: string
): Promise<void> {
  const { data: configs } = await adminClient
    .from("interview_configs")
    .select("id")
    .eq("interview_topic_id", topicId);
  const configIds = (configs ?? []).map((config) => config.id);
  if (configIds.length > 0) {
    await adminClient
      .from("interview_sessions")
      .delete()
      .in("interview_config_id", configIds);
  }
  await adminClient.from("interview_topics").delete().eq("id", topicId);
}

/**
 * テスト用に、議題とそのインタビュー設定（質問1つ）を作る（AIインタビュー広場 P7）
 *
 * 設定は admin の議題の設定と同じ形（モード loop・モデル既定・ナレッジソースなし。D3 §3-1）。
 * 作成者は null（作成者のアカウントを作らずに、オープン中の議題を何件でも作れるようにする）。
 * 後片付けは cleanupTestInterviewTopic（セッションごと消す）。
 */
export async function createTestTopicInterviewData(
  topicOverrides: Partial<InterviewTopicInsert> = openTopicColumns()
) {
  const topic = await createTestInterviewTopic(null, {
    title: `テスト議題の問い ${Date.now()}`,
    body_md: "## 背景\n\nテスト議題の本文",
    ...topicOverrides,
  });

  const { data: config, error: configError } = await adminClient
    .from("interview_configs")
    .insert({
      interview_topic_id: topic.id,
      name: "議題のインタビュー設定",
      mode: "loop",
      themes: ["テストのテーマ"],
      estimated_duration: 10,
    })
    .select()
    .single();
  if (configError || !config)
    throw new Error(
      `議題の interview_config 作成失敗: ${configError?.message}`
    );

  const { data: question, error: questionError } = await adminClient
    .from("interview_questions")
    .insert({
      interview_config_id: config.id,
      question: "このことで困った経験はありますか？",
      question_order: 1,
    })
    .select()
    .single();
  if (questionError || !question)
    throw new Error(
      `議題の interview_question 作成失敗: ${questionError?.message}`
    );

  return { topic, config, question };
}

/** テスト用に、オープン中の議題をクローズする（画面を開いたままクローズされた場合を作る） */
export async function closeTestInterviewTopic(topicId: string): Promise<void> {
  const { error } = await adminClient
    .from("interview_topics")
    .update({
      status: "closed",
      closed_at: new Date().toISOString(),
      closed_reason: "manual",
    })
    .eq("id", topicId);
  if (error) throw new Error(`interview_topic クローズ失敗: ${error.message}`);
}

/**
 * テスト用に、議題の回答（完了したセッションと個別レポート）を作る（AIインタビュー広場 P10）
 *
 * 議題の状態は見ない（クローズ済みの議題にも作れる。受付の判定はアプリ層で行い、DB では止めないため）。
 * 回答者のアカウントは作らない（user_id はランダムな UUID）。後片付けは cleanupTestInterviewTopic（セッションごと消す）。
 *
 * @param completedAt 完了した日時。null なら途中のセッション。既定は1時間前
 * @param report 個別レポート。null なら作らない。既定は公開していない（本人・運営者とも非公開）レポート
 */
export async function createTestTopicResponse(
  configId: string,
  {
    completedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    userId = randomUUID(),
    report = {},
  }: {
    completedAt?: string | null;
    userId?: string;
    report?: {
      isPublicByUser?: boolean;
      isPublicByAdmin?: boolean;
      summary?: string;
    } | null;
  } = {}
) {
  const startedAt = new Date(
    new Date(completedAt ?? Date.now()).getTime() - 10 * 60 * 1000
  ).toISOString();
  const { data: session, error: sessionError } = await adminClient
    .from("interview_sessions")
    .insert({
      interview_config_id: configId,
      user_id: userId,
      started_at: startedAt,
      completed_at: completedAt,
    })
    .select()
    .single();
  if (sessionError || !session)
    throw new Error(`interview_session 作成失敗: ${sessionError?.message}`);

  if (report === null) {
    return { session, report: null };
  }

  const { data: createdReport, error: reportError } = await adminClient
    .from("interview_report")
    .insert({
      interview_session_id: session.id,
      summary: report.summary ?? "テストの回答の要約",
      opinions: [{ title: "テストの意見", content: "テストの意見の中身" }],
      is_public_by_user: report.isPublicByUser ?? false,
      is_public_by_admin: report.isPublicByAdmin ?? false,
    })
    .select()
    .single();
  if (reportError || !createdReport)
    throw new Error(`interview_report 作成失敗: ${reportError?.message}`);

  return { session, report: createdReport };
}

/**
 * テスト用に、議題の論点分析のバージョン（レポート）を作る（AIインタビュー広場 P10）
 *
 * 議題はクローズしていること（DB のトリガーで、クローズしていない議題には作れない。P9）。
 * 失敗以外のバージョンは議題ごとに1つまで（部分ユニークインデックス）。
 * 後片付けは cleanupTestInterviewTopic（議題の削除で CASCADE）。
 */
export async function createTestTopicReportVersion(
  topicId: string,
  {
    version = 1,
    status = "completed",
    summaryMd = null,
    sessionsCount,
    topics = [],
  }: {
    version?: number;
    status?: "pending" | "running" | "completed" | "failed";
    summaryMd?: string | null;
    /** intermediate_results.sessions_count。省略すると中間結果を書かない */
    sessionsCount?: number;
    topics?: Array<{
      name: string;
      description_md: string;
      representative_opinions?: Database["public"]["Tables"]["topic_analysis_topics"]["Insert"]["representative_opinions"];
    }>;
  } = {}
) {
  const { data: created, error } = await adminClient
    .from("topic_analysis_versions")
    .insert({
      interview_topic_id: topicId,
      version,
      status,
      summary_md: summaryMd,
      intermediate_results:
        sessionsCount === undefined ? null : { sessions_count: sessionsCount },
      completed_at:
        status === "completed" || status === "failed"
          ? new Date().toISOString()
          : null,
    })
    .select()
    .single();
  if (error || !created)
    throw new Error(`topic_analysis_version 作成失敗: ${error?.message}`);

  if (topics.length > 0) {
    const { error: topicsError } = await adminClient
      .from("topic_analysis_topics")
      .insert(
        topics.map((topic, index) => ({
          version_id: created.id,
          name: topic.name,
          description_md: topic.description_md,
          representative_opinions: topic.representative_opinions ?? [],
          sort_order: index,
        }))
      );
    if (topicsError)
      throw new Error(`topic_analysis_topics 作成失敗: ${topicsError.message}`);
  }

  return created;
}
