import "server-only";
import { createAdminClient } from "@dejimin-gikai/supabase";
import { createAuditedAdminClient } from "@/features/audit-logs/server/lib/create-audited-admin-client";
import type { AuditActor } from "@/features/audit-logs/shared/utils/audit-actor";
import { isUuid } from "@/lib/utils/is-uuid";
import type {
  PlazaTopicRow,
  PlazaTopicSummaryRow,
} from "../../shared/types/plaza-topic";
import type {
  TopicManualCloseRecord,
  TopicOpenRecord,
} from "../../shared/utils/topic-lifecycle";
import {
  TOPIC_MUTABLE_STATUSES,
  type TopicActor,
} from "../../shared/utils/topic-permissions";
import type { NormalizedTopicInput } from "../../shared/utils/validate-topic-input";

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";

/** オープンは1人1つを守る部分ユニークインデックス（マイグレーション 20261112210000） */
const ONE_OPEN_PER_AUTHOR_INDEX = "interview_topics_one_open_per_author";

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
 * その間に回答が始まった場合は、DB のトリガー（guard_interview_topic_with_responses）が止めるので、これも false を返す。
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

  if (error?.code === CHECK_VIOLATION) {
    return false;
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
 * 更新と同じく、作成者と状態を条件に入れる。消せなければ false。回答が始まっていれば DB のトリガーが止める。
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

  if (error?.code === CHECK_VIOLATION) {
    return false;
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

/** オープンの結果 */
export type OpenTopicOutcome =
  /** オープンした */
  | "opened"
  /** 同じ作成者の別の議題が先にオープンした（同時に押した場合など） */
  | "already_open"
  /** 議題が無いか、下書きでなくなっていた */
  | "not_updated";

/**
 * 自分の下書きをオープンにする（監査ログに実行者が残る）
 *
 * 呼ぶ前に validateTopicOpen で「オープン中の議題が無いこと」も確かめるが、確かめてから書くまでの間に
 * 別の議題がオープンした場合は、部分ユニークインデックスの違反を already_open として返す。
 */
export async function openOwnDraftTopic(
  actor: AuditActor,
  id: string,
  record: TopicOpenRecord
): Promise<OpenTopicOutcome> {
  const supabase = createAuditedAdminClient(actor);
  const { data, error } = await supabase
    .from("interview_topics")
    .update(record)
    .eq("id", id)
    .eq("author_user_id", actor.id)
    .eq("status", "draft")
    .select("id");

  if (
    error?.code === UNIQUE_VIOLATION &&
    error.message.includes(ONE_OPEN_PER_AUTHOR_INDEX)
  ) {
    return "already_open";
  }
  if (error) {
    throw new Error(`Failed to open interview topic: ${error.message}`, {
      cause: error,
    });
  }
  return (data ?? []).length > 0 ? "opened" : "not_updated";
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
