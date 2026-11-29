import "server-only";
import { createAdminClient } from "@dejimin-gikai/supabase";
import type { PlazaReportListRow } from "../../shared/types/plaza-topic-report";
import type {
  ReportTopicRow,
  ReportVersionRow,
} from "../../shared/utils/build-plaza-topic-report";

/**
 * クローズ済みの議題を、seed で決まるランダムな順に1ページ分引く（SQL 関数 list_closed_plaza_topics。P10）
 *
 * 下書き・オープン中・取り下げ済みの議題と、seed の発行より後にクローズした議題は含めない。
 * 検索語は、タイトル・本文・作成者名・会派名に文字どおりに部分一致させる（エスケープは SQL 関数で行う）。
 */
export async function findClosedPlazaTopics({
  seed,
  closedBefore,
  keyword,
  limit,
  offset,
}: {
  seed: string;
  closedBefore: Date;
  /** 空文字なら絞り込まない */
  keyword: string;
  limit: number;
  offset: number;
}): Promise<PlazaReportListRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("list_closed_plaza_topics", {
    p_seed: seed,
    p_closed_before: closedBefore.toISOString(),
    p_keyword: keyword || undefined,
    p_limit: limit,
    p_offset: offset,
  });

  if (error) {
    throw new Error(`Failed to list closed plaza topics: ${error.message}`);
  }
  return data ?? [];
}

/**
 * 議題の論点分析のバージョンを、新しい順に引く（レポートの状態と、完了した版の全体サマリ）
 *
 * 中間結果（intermediate_results）は大きいので、回答数不足の判定に使う sessions_count だけを読む。
 */
export async function findTopicReportVersions(
  topicId: string
): Promise<ReportVersionRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select(
      "id, status, summary_md, sessions_count:intermediate_results->sessions_count"
    )
    .eq("interview_topic_id", topicId)
    .order("version", { ascending: false });

  if (error) {
    throw new Error(
      `Failed to fetch topic analysis versions: ${error.message}`
    );
  }
  return data ?? [];
}

/** 完了した版の論点を、並び順に引く（来訪者に見せる列だけ） */
export async function findReportTopicsByVersionId(
  versionId: string
): Promise<ReportTopicRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("topic_analysis_topics")
    .select("name, description_md, representative_opinions")
    .eq("version_id", versionId)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch topic analysis topics: ${error.message}`);
  }
  return data ?? [];
}

/**
 * 議題のインタビューのうち、クローズした時点までに完了したものを数える
 *
 * レポートの分析の対象と同じ数え方（admin の countCompletedInterviewSessions。やり直しでアーカイブされた完了済みも数える）。
 */
export async function countTopicResponsesCompletedBefore(
  topicId: string,
  closedAt: string
): Promise<number> {
  const supabase = createAdminClient();
  const { count, error } = await supabase
    .from("interview_sessions")
    .select("id, interview_configs!inner(interview_topic_id)", {
      count: "exact",
      head: true,
    })
    .eq("interview_configs.interview_topic_id", topicId)
    .not("completed_at", "is", null)
    .lte("completed_at", closedAt);

  if (error) {
    throw new Error(`Failed to count topic responses: ${error.message}`);
  }
  return count ?? 0;
}

/**
 * 議題の回答のうち、個別レポートを公開しているもの（本人と運営者の両方が公開）を、セッションの ID から引く
 *
 * 議題がクローズしているかは、呼び出し側で確かめておくこと（公開はクローズ後に限る。K6）。
 * 別の議題のセッションの ID が混ざっていても拾わないよう、議題でも絞る。
 *
 * @returns セッションの ID → 個別レポートの ID
 */
export async function findPublicTopicReportIdsBySessionIds(
  topicId: string,
  sessionIds: readonly string[]
): Promise<Map<string, string>> {
  if (sessionIds.length === 0) return new Map();

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("interview_report")
    .select(
      "id, interview_session_id, interview_sessions!inner(interview_configs!inner(interview_topic_id))"
    )
    .in("interview_session_id", [...sessionIds])
    .eq("is_public_by_user", true)
    .eq("is_public_by_admin", true)
    .eq("interview_sessions.interview_configs.interview_topic_id", topicId);

  if (error) {
    throw new Error(`Failed to fetch public topic reports: ${error.message}`);
  }
  return new Map(
    (data ?? []).map((report) => [report.interview_session_id, report.id])
  );
}
