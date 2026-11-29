import "server-only";

import { createAdminClient } from "@dejimin-gikai/supabase";
import type { ReactionCounts, ReactionType } from "../../shared/types";

/** リアクションできるかを決めるのに使う、レポートの公開の状態（判定は canReactToReport） */
export interface ReportPublicStatus {
  /** レポートが見つかったか */
  found: boolean;
  isPublicByUser: boolean;
  isPublicByAdmin: boolean;
  /** 議案のレポートなら議案の ID */
  billId: string | null;
  /** 議題（AIインタビュー広場）のレポートなら、議題の状態と取り下げ */
  topic: { status: string; withdrawnAt: string | null } | null;
}

/**
 * レポートの公開の状態と、紐づく議案・議題をサーバー側で解決して返す
 *
 * 公開してよいかの判定は canReactToReport（議案: 本人と運営者の公開。議題: ほかにクローズ済みであること。K6）。
 */
export async function getReportPublicStatus(
  reportId: string
): Promise<ReportPublicStatus> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_report")
    .select(
      "is_public_by_admin, is_public_by_user, interview_sessions(interview_configs(bill_id, interview_topics(status, withdrawn_at)))"
    )
    .eq("id", reportId)
    .maybeSingle();

  if (error || !data) {
    return {
      found: false,
      isPublicByUser: false,
      isPublicByAdmin: false,
      billId: null,
      topic: null,
    };
  }

  const session = data.interview_sessions as {
    interview_configs: {
      bill_id: string | null;
      interview_topics: { status: string; withdrawn_at: string | null } | null;
    } | null;
  } | null;
  const config = session?.interview_configs ?? null;
  const topic = config?.interview_topics ?? null;

  return {
    found: true,
    isPublicByUser: data.is_public_by_user,
    isPublicByAdmin: data.is_public_by_admin,
    billId: config?.bill_id ?? null,
    topic: topic
      ? { status: topic.status, withdrawnAt: topic.withdrawn_at }
      : null,
  };
}

/**
 * レポートIDからリアクション数をSQL COUNTで集計して返す
 */
export async function findReactionCountsByReportId(
  reportId: string
): Promise<ReactionCounts> {
  const supabase = createAdminClient();
  const [helpfulResult, hmmResult] = await Promise.all([
    supabase
      .from("report_reactions")
      .select("*", { count: "exact", head: true })
      .eq("interview_report_id", reportId)
      .eq("reaction_type", "helpful"),
    supabase
      .from("report_reactions")
      .select("*", { count: "exact", head: true })
      .eq("interview_report_id", reportId)
      .eq("reaction_type", "hmm"),
  ]);

  if (helpfulResult.error) {
    throw new Error(
      `Failed to fetch helpful count: ${helpfulResult.error.message}`
    );
  }
  if (hmmResult.error) {
    throw new Error(`Failed to fetch hmm count: ${hmmResult.error.message}`);
  }

  return {
    helpful: helpfulResult.count ?? 0,
    hmm: hmmResult.count ?? 0,
  };
}

/**
 * ユーザーの現在のリアクションを取得
 */
export async function findUserReaction(
  reportId: string,
  userId: string
): Promise<ReactionType | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("report_reactions")
    .select("reaction_type")
    .eq("interview_report_id", reportId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch user reaction: ${error.message}`);
  }

  return data ? (data.reaction_type as ReactionType) : null;
}

/**
 * リアクションをupsert（なければ挿入、あれば更新）
 */
export async function upsertReaction(
  reportId: string,
  userId: string,
  reactionType: ReactionType
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("report_reactions").upsert(
    {
      interview_report_id: reportId,
      user_id: userId,
      reaction_type: reactionType,
    },
    { onConflict: "interview_report_id,user_id" }
  );

  if (error) {
    throw new Error(`Failed to upsert reaction: ${error.message}`);
  }
}

/**
 * リアクションを削除
 */
export async function deleteReaction(
  reportId: string,
  userId: string
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("report_reactions")
    .delete()
    .eq("interview_report_id", reportId)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to delete reaction: ${error.message}`);
  }
}

/**
 * 複数レポートのリアクション数をDB側で集約して一括取得
 * RPC関数でGROUP BY集計を行い、転送量を最小化する
 */
export async function findReactionCountsByReportIds(
  reportIds: string[]
): Promise<Map<string, ReactionCounts>> {
  const countsMap = new Map<string, ReactionCounts>();
  if (reportIds.length === 0) return countsMap;

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("count_reactions_by_report_ids", {
    report_ids: reportIds,
  });

  if (error) {
    throw new Error(`Failed to fetch reaction counts: ${error.message}`);
  }

  for (const row of data) {
    const counts = countsMap.get(row.interview_report_id) ?? {
      helpful: 0,
      hmm: 0,
    };
    counts[row.reaction_type as ReactionType] = Number(row.cnt);
    countsMap.set(row.interview_report_id, counts);
  }

  return countsMap;
}

/**
 * 複数レポートに対するユーザーのリアクションを一括取得
 */
export async function findUserReactionsByReportIds(
  reportIds: string[],
  userId: string
): Promise<Map<string, ReactionType>> {
  const reactionsMap = new Map<string, ReactionType>();
  if (reportIds.length === 0) return reactionsMap;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("report_reactions")
    .select("interview_report_id, reaction_type")
    .in("interview_report_id", reportIds)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to fetch user reactions: ${error.message}`);
  }

  for (const row of data) {
    reactionsMap.set(
      row.interview_report_id,
      row.reaction_type as ReactionType
    );
  }

  return reactionsMap;
}
