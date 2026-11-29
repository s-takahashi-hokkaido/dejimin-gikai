import "server-only";
import { createAdminClient } from "@dejimin-gikai/supabase";
import { createAuditedAdminClient } from "@/features/audit-logs/server/lib/create-audited-admin-client";
import type { AuditActor } from "@/features/audit-logs/shared/utils/audit-actor";
import { isDbRuleViolation } from "@/lib/utils/db-rule-violation";
import { isUuid } from "@/lib/utils/is-uuid";
import type {
  PlazaTopicRow,
  PlazaTopicSummaryRow,
} from "../../shared/types/plaza-topic";
import type {
  TopicExpiredCloseRecord,
  TopicManualCloseRecord,
  TopicOpenRecord,
} from "../../shared/utils/topic-lifecycle";
import {
  TOPIC_MUTABLE_STATUSES,
  type TopicActor,
} from "../../shared/utils/topic-permissions";
import type { NormalizedTopicInput } from "../../shared/utils/validate-topic-input";

/** 作成者の現在のプロフィール（下書きの作成者の表示に使う） */
const AUTHOR_SELECT =
  "author:admin_profiles(display_name, role, faction:factions(display_name))";

/** 詳細で読む列（本文つき） */
const TOPIC_SELECT = `*, ${AUTHOR_SELECT}`;

/** 一覧で読む列。本文（最大2万字）は一覧に出さないので読まない */
const TOPIC_SUMMARY_SELECT = `id, author_user_id, title, status, opened_at, closes_at, closed_at, closed_reason, author_display_name, author_role, author_faction_name, withdrawn_at, withdrawn_reason, created_at, updated_at, ${AUTHOR_SELECT}`;

/**
 * その人が見てよい議題をすべて読む
 *
 * 運営者は全件。議員・出馬者は、自分の議題と、ほかの人の下書き以外（K1）。
 * 画面の側でも canViewTopic で絞るが、ほかの人の下書きはそもそも読まない。
 */
export async function findTopicsVisibleTo(
  actor: TopicActor
): Promise<PlazaTopicSummaryRow[]> {
  const supabase = createAdminClient();
  let query = supabase.from("interview_topics").select(TOPIC_SUMMARY_SELECT);

  if (actor.role !== "admin") {
    // フィルタの文字列に埋め込むので、UUID の形であることを確かめておく
    if (!isUuid(actor.id)) {
      throw new Error("Invalid user id");
    }
    query = query.or(`author_user_id.eq.${actor.id},status.neq.draft`);
  }

  // 並び順は画面の側（groupTopicsByStatus）で決める。ここは読む順を安定させるだけ
  const { data, error } = await query
    .order("updated_at", { ascending: false })
    .order("id", { ascending: true });
  if (error) {
    throw new Error(`Failed to fetch interview topics: ${error.message}`, {
      cause: error,
    });
  }
  return data ?? [];
}

/** 議題を1件読む。無ければ null */
export async function findTopicById(id: string): Promise<PlazaTopicRow | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_topics")
    .select(TOPIC_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return data;
}

/** 下書きの議題を作り、ID を返す（監査ログに実行者が残る） */
export async function insertDraftTopic(
  actor: AuditActor,
  input: NormalizedTopicInput
): Promise<string> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase
    .from("interview_topics")
    .insert({
      author_user_id: actor.id,
      title: input.title,
      body_md: input.bodyMd,
      status: "draft",
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`Failed to create interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return data.id;
}

/**
 * 自分の議題のタイトルと本文を変える（監査ログに実行者が残る）
 *
 * 作成者と状態（下書き・オープン中）も条件に入れて書き込む。読んでから書くまでの間にクローズされた場合などに、
 * 書き込まずに false を返す（権限の判定は呼び出し側で先に行う）。
 * その間に回答が始まった場合は、DB のトリガー（guard_interview_topic_with_responses）が止め、その理由を投げる。
 */
export async function updateOwnTopic(
  actor: AuditActor,
  id: string,
  input: NormalizedTopicInput
): Promise<boolean> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase
    .from("interview_topics")
    .update({ title: input.title, body_md: input.bodyMd })
    .eq("id", id)
    .eq("author_user_id", actor.id)
    .in("status", TOPIC_MUTABLE_STATUSES)
    .select("id");

  if (isDbRuleViolation(error)) {
    throw new Error(error.message, { cause: error });
  }
  if (error) {
    throw new Error(`Failed to update interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return (data ?? []).length > 0;
}

/**
 * 自分の議題を消す（監査ログに実行者が残る）
 *
 * 更新と同じく、作成者と状態を条件に入れる。消せなければ false。回答が始まっていれば DB のトリガーが止め、その理由を投げる。
 * 議題に紐づくインタビュー設定は、外部キーの on delete cascade で一緒に消える。
 */
export async function deleteOwnTopic(
  actor: AuditActor,
  id: string
): Promise<boolean> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase
    .from("interview_topics")
    .delete()
    .eq("id", id)
    .eq("author_user_id", actor.id)
    .in("status", TOPIC_MUTABLE_STATUSES)
    .select("id");

  if (isDbRuleViolation(error)) {
    throw new Error(error.message, { cause: error });
  }
  if (error) {
    throw new Error(`Failed to delete interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return (data ?? []).length > 0;
}

/** その人にオープン中の議題があるか */
export async function hasOpenTopicByAuthor(
  authorUserId: string
): Promise<boolean> {
  const supabase = createAdminClient();
  const { count, error } = await supabase
    .from("interview_topics")
    .select("id", { count: "exact", head: true })
    .eq("author_user_id", authorUserId)
    .eq("status", "open");

  if (error) {
    throw new Error(`Failed to count open interview topics: ${error.message}`, {
      cause: error,
    });
  }
  return (count ?? 0) > 0;
}

/** オープンの結果（DB の関数 open_interview_topic の戻り値） */
const OPEN_TOPIC_OUTCOMES = [
  /** オープンした */
  "opened",
  /** 同じ作成者の別の議題が先にオープンした（同時に押した場合など） */
  "already_open",
  /** 本文・テーマ・質問のどれかが無い（確かめた後に別の画面で消された場合など） */
  "not_ready",
  /** 議題が無いか、その人の下書きでなくなっていた */
  "not_updated",
] as const;

export type OpenTopicOutcome = (typeof OPEN_TOPIC_OUTCOMES)[number];

function isOpenTopicOutcome(value: unknown): value is OpenTopicOutcome {
  return (
    typeof value === "string" &&
    (OPEN_TOPIC_OUTCOMES as readonly string[]).includes(value)
  );
}

/**
 * 自分の下書きをオープンにする（監査ログに実行者が残る）
 *
 * 呼ぶ前に validateTopicOpen で条件を確かめるが、確かめてから書くまでの間に別の議題がオープンしたり、
 * 別の画面でテーマや質問が消されたりしうる。DB の関数 open_interview_topic が、議題と設定の行をロックしたまま
 * 本文・テーマ・質問を確かめてから状態を変え、結果を返す。
 */
export async function openOwnDraftTopic(
  actor: AuditActor,
  id: string,
  record: TopicOpenRecord
): Promise<OpenTopicOutcome> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase.rpc("open_interview_topic", {
    p_topic_id: id,
    p_author_user_id: actor.id,
    p_opened_at: record.opened_at,
    p_closes_at: record.closes_at,
    p_author_display_name: record.author_display_name,
    p_author_role: record.author_role,
    // 出馬者は会派を持たないので渡さない（関数の既定値 null になる）
    ...(record.author_faction_name !== null && {
      p_author_faction_name: record.author_faction_name,
    }),
  });

  if (error) {
    throw new Error(`Failed to open interview topic: ${error.message}`, {
      cause: error,
    });
  }
  if (!isOpenTopicOutcome(data)) {
    throw new Error(`Unexpected result of open_interview_topic: ${data}`);
  }
  return data;
}

/**
 * 自分のオープン中の議題をクローズする（監査ログに実行者が残る）
 *
 * 作成者と状態を条件に入れる。同時に2回押した場合や、自動クローズ（P9）と重なった場合は、後の方が false になる。
 */
export async function closeOwnOpenTopic(
  actor: AuditActor,
  id: string,
  record: TopicManualCloseRecord
): Promise<boolean> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase
    .from("interview_topics")
    .update(record)
    .eq("id", id)
    .eq("author_user_id", actor.id)
    .eq("status", "open")
    .select("id");

  if (error) {
    throw new Error(`Failed to close interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return (data ?? []).length > 0;
}

/** オープン中の議題と、その自動クローズの期限（期限切れを探すため。1人1つなので件数は作成者の数まで） */
export async function findOpenTopicDeadlines(): Promise<
  { id: string; status: string; closes_at: string | null }[]
> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_topics")
    .select("id, status, closes_at")
    .eq("status", "open");

  if (error) {
    throw new Error(`Failed to fetch open interview topics: ${error.message}`, {
      cause: error,
    });
  }
  return data ?? [];
}

/**
 * 期限切れの議題をクローズする（定期実行から。クローズしたら true）
 *
 * 実行者は人ではないので createAdminClient で書く（変更履歴には「直接操作」として、closed_reason: expired つきで残る）。
 * 状態と期限も条件に入れる。作成者が同時にクローズした場合や、内部 API が続けて呼ばれた場合は、後の方が false になる。
 */
export async function closeExpiredTopic(
  id: string,
  record: TopicExpiredCloseRecord
): Promise<boolean> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_topics")
    .update(record)
    .eq("id", id)
    .eq("status", "open")
    .lte("closes_at", record.closed_at)
    .select("id");

  if (error) {
    throw new Error(
      `Failed to close expired interview topic: ${error.message}`,
      {
        cause: error,
      }
    );
  }
  return (data ?? []).length > 0;
}

/** クローズ済みの議題と、その論点分析のバージョンの状態（レポートを作り損ねた議題を拾い直すため） */
export async function findClosedTopicsWithReportVersions(): Promise<
  {
    id: string;
    closedAt: string | null;
    versions: { id: string; status: string }[];
  }[]
> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_topics")
    .select("id, closed_at, versions:topic_analysis_versions(id, status)")
    .eq("status", "closed")
    .order("closed_at", { ascending: true });

  if (error) {
    throw new Error(
      `Failed to fetch closed interview topics: ${error.message}`,
      {
        cause: error,
      }
    );
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    closedAt: row.closed_at,
    versions: row.versions,
  }));
}
