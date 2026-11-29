import "server-only";

import {
  type InterviewSubject,
  type InterviewSubjectRef,
  subjectColumn,
  subjectFromTopic,
} from "@dejimin-gikai/shared/interview-subject";
import { createAdminClient } from "@dejimin-gikai/supabase";
import type {
  InterviewReportRoleValue,
  IntermediateResults,
  PhaseData,
} from "../../shared/types";
import { subjectFromBill } from "../../shared/utils/subject-from-bill";

/** バージョンの行で、対象を指す列（どちらか一方だけを持つ。DB の CHECK 制約） */
function subjectColumns(subject: InterviewSubjectRef): {
  bill_id: string | null;
  interview_topic_id: string | null;
} {
  return subject.kind === "bill"
    ? { bill_id: subject.id, interview_topic_id: null }
    : { bill_id: null, interview_topic_id: subject.id };
}

/** ユニーク制約の違反（PostgreSQL の SQLSTATE） */
const UNIQUE_VIOLATION = "23505";

/** 新しいバージョンの行を入れる（version番号は対象ごとに自動インクリメント）。エラーはそのまま返す */
async function insertNextVersion(subject: InterviewSubjectRef) {
  const supabase = createAdminClient();

  // 現在の最大バージョン番号を取得（議案・議題それぞれで採番する。ユニーク制約も対象ごと）
  const { data: existing } = await supabase
    .from("topic_analysis_versions")
    .select("version")
    .eq(subjectColumn(subject), subject.id)
    .order("version", { ascending: false })
    .limit(1);

  const nextVersion =
    existing && existing.length > 0 ? existing[0].version + 1 : 1;

  return supabase
    .from("topic_analysis_versions")
    .insert({
      ...subjectColumns(subject),
      version: nextVersion,
      status: "pending",
    })
    .select()
    .single();
}

/**
 * 新しいバージョンを作成する（version番号は対象ごとに自動インクリメント）
 */
export async function createVersion(subject: InterviewSubjectRef) {
  const { data, error } = await insertNextVersion(subject);

  if (error) {
    throw new Error(
      `Failed to create topic analysis version: ${error.message}`
    );
  }

  return data;
}

/**
 * 議題の新しいバージョンを作る。作成中・完了のバージョンがすでにあれば作らずに null を返す
 *
 * 呼ぶ前に decideTopicAnalysisStart で確かめるが、同時に呼ばれた場合（クローズの直後に定期実行が回るなど）は
 * DB の部分ユニークインデックス topic_analysis_versions_one_active_per_interview_topic が後の方を止める。
 * 番号の採番が重なったとき（ユニーク制約 (interview_topic_id, version)）も、先に作った方がいるので同じく null にする。
 */
export async function createTopicVersionUnlessActive(topicId: string) {
  const { data, error } = await insertNextVersion({
    kind: "topic",
    id: topicId,
  });

  if (error?.code === UNIQUE_VIOLATION) {
    return null;
  }
  if (error) {
    throw new Error(
      `Failed to create topic analysis version: ${error.message}`,
      { cause: error }
    );
  }

  return data;
}

/**
 * バージョンのステータスを更新する
 */
export async function updateVersionStatus(
  versionId: string,
  status: "pending" | "running" | "completed" | "failed",
  errorMessage?: string
) {
  const supabase = createAdminClient();

  const updateData: Record<string, unknown> = {
    status,
    error_message: errorMessage ?? null,
  };

  if (status === "running") {
    updateData.started_at = new Date().toISOString();
  }
  if (status === "completed" || status === "failed") {
    updateData.completed_at = new Date().toISOString();
    updateData.current_step = null;
  }

  const { error } = await supabase
    .from("topic_analysis_versions")
    .update(updateData)
    .eq("id", versionId);

  if (error) {
    throw new Error(`Failed to update version status: ${error.message}`);
  }
}

/**
 * バージョンの現在のステップを更新する
 */
export async function updateVersionStep(
  versionId: string,
  currentStep: string
) {
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("topic_analysis_versions")
    .update({ current_step: currentStep })
    .eq("id", versionId);

  if (error) {
    throw new Error(`Failed to update version step: ${error.message}`);
  }
}

/**
 * バージョンの解析結果を保存し、完了にする
 *
 * 作成中（pending・running）のバージョンだけを完了にする。進まなくなったとみなして定期実行が失敗にした
 * バージョン（P9）が、後から走り終えても完了に戻らないようにするため（その間に作り直しが始まっていることがある）。
 */
export async function updateVersionResult(
  versionId: string,
  summaryMd: string,
  intermediateResults: IntermediateResults
) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .update({
      summary_md: summaryMd,
      intermediate_results: intermediateResults as never,
      status: "completed",
      completed_at: new Date().toISOString(),
      current_step: null,
    })
    .eq("id", versionId)
    .in("status", ["pending", "running"])
    .select("id");

  if (error) {
    throw new Error(`Failed to update version result: ${error.message}`);
  }
  if ((data ?? []).length === 0) {
    throw new Error(
      "解析の途中でバージョンが作成中ではなくなったため、結果を保存しませんでした"
    );
  }
}

/**
 * フェーズ間データを保存する
 */
export async function savePhaseData(versionId: string, phaseData: PhaseData) {
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("topic_analysis_versions")
    .update({ phase_data: phaseData as never })
    .eq("id", versionId);

  if (error) {
    throw new Error(`Failed to save phase data: ${error.message}`);
  }
}

/**
 * フェーズ間データを読み込む
 */
export async function loadPhaseData(versionId: string): Promise<PhaseData> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select("phase_data")
    .eq("id", versionId)
    .single();

  if (error) {
    throw new Error(`Failed to load phase data: ${error.message}`);
  }

  if (!data.phase_data) {
    throw new Error(`Phase data not found for version ${versionId}`);
  }

  return data.phase_data as PhaseData;
}

/**
 * 対象（議案・議題）のバージョン一覧を取得する
 */
export async function findVersionsBySubject(subject: InterviewSubjectRef) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select("*")
    .eq(subjectColumn(subject), subject.id)
    .order("version", { ascending: false });

  if (error) {
    throw new Error(
      `Failed to fetch topic analysis versions: ${error.message}`
    );
  }

  return data;
}

/**
 * 対象のバージョンの状態だけを、新しい順に取得する（分析を始めてよいかの判定とレポートの状態に使う）
 */
export async function findVersionStatusesBySubject(
  subject: InterviewSubjectRef
) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select("id, version, status, error_message, updated_at, completed_at")
    .eq(subjectColumn(subject), subject.id)
    .order("version", { ascending: false });

  if (error) {
    throw new Error(
      `Failed to fetch topic analysis versions: ${error.message}`
    );
  }

  return data;
}

/** 議題の分析で、作成中（pending・running）のバージョンをすべて取得する（止まったものを探すため） */
export async function findActiveTopicVersions() {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select("id, interview_topic_id, status, updated_at")
    .not("interview_topic_id", "is", null)
    .in("status", ["pending", "running"]);

  if (error) {
    throw new Error(
      `Failed to fetch active topic analysis versions: ${error.message}`
    );
  }

  return data;
}

/**
 * 作成中のまま進まなくなったバージョンを失敗にする。失敗にしたら true
 *
 * 確かめてから書くまでの間に進んだ（更新された・完了した）バージョンは、条件に合わなくなるので書き換えない。
 *
 * @param updatedBefore この日時より後に更新されていないものだけを失敗にする
 */
export async function failStaleVersion(
  versionId: string,
  updatedBefore: string,
  errorMessage: string
): Promise<boolean> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .update({
      status: "failed",
      error_message: errorMessage,
      completed_at: new Date().toISOString(),
      current_step: null,
    })
    .eq("id", versionId)
    .in("status", ["pending", "running"])
    .lte("updated_at", updatedBefore)
    .select("id");

  if (error) {
    throw new Error(`Failed to fail stale version: ${error.message}`);
  }

  return (data ?? []).length > 0;
}

/**
 * バージョンを ID で取得する
 */
export async function findVersionById(versionId: string) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_versions")
    .select("*")
    .eq("id", versionId)
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return null;
    }
    throw new Error(`Failed to fetch topic analysis version: ${error.message}`);
  }

  return data;
}

/**
 * トピックを一括作成する
 */
export async function createTopics(
  versionId: string,
  topics: Array<{
    name: string;
    description_md: string;
    representative_opinions: Array<{
      session_id: string;
      opinion_title: string;
      opinion_content: string;
      source_message_content?: string | null;
    }>;
    sort_order: number;
  }>
) {
  const supabase = createAdminClient();

  const rows = topics.map((topic) => ({
    version_id: versionId,
    name: topic.name,
    description_md: topic.description_md,
    representative_opinions: topic.representative_opinions as never,
    sort_order: topic.sort_order,
  }));

  const { data, error } = await supabase
    .from("topic_analysis_topics")
    .insert(rows)
    .select();

  if (error) {
    throw new Error(`Failed to create topic analysis topics: ${error.message}`);
  }

  return data;
}

/**
 * 分類を一括作成する
 */
export async function createClassifications(
  versionId: string,
  classifications: Array<{
    interview_report_id: string;
    topic_id: string;
    opinion_index: number;
  }>
) {
  const supabase = createAdminClient();

  const rows = classifications.map((c) => ({
    version_id: versionId,
    interview_report_id: c.interview_report_id,
    topic_id: c.topic_id,
    opinion_index: c.opinion_index,
  }));

  const { error } = await supabase
    .from("topic_analysis_classifications")
    .insert(rows);

  if (error) {
    throw new Error(`Failed to create classifications: ${error.message}`);
  }
}

/**
 * バージョンのトピック一覧を取得する
 */
export async function findTopicsByVersionId(versionId: string) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_topics")
    .select("*")
    .eq("version_id", versionId)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch topic analysis topics: ${error.message}`);
  }

  return data;
}

/**
 * バージョンの分類一覧を取得する
 */
export async function findClassificationsByVersionId(versionId: string) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("topic_analysis_classifications")
    .select("*")
    .eq("version_id", versionId);

  if (error) {
    throw new Error(`Failed to fetch classifications: ${error.message}`);
  }

  return data;
}

/**
 * 分析の対象の中身を取得する（D2 §4-3）
 *
 * 議案はふつう（normal）のコンテンツのタイトル・要約・本文を、議題は問いと本文を返す。
 */
export async function fetchInterviewSubject(
  subject: InterviewSubjectRef
): Promise<InterviewSubject> {
  if (subject.kind === "topic") {
    const topic = await findInterviewTopicForAnalysis(subject.id);
    if (!topic) {
      throw new Error(`Interview topic not found: ${subject.id}`);
    }
    return subjectFromTopic(topic);
  }

  const supabase = createAdminClient();

  const { data: bill, error: billError } = await supabase
    .from("bills")
    .select("*")
    .eq("id", subject.id)
    .single();

  if (billError) {
    throw new Error(`Failed to fetch bill: ${billError.message}`);
  }

  const { data: contents, error: contentsError } = await supabase
    .from("bill_contents")
    .select("*")
    .eq("bill_id", subject.id);

  if (contentsError) {
    throw new Error(`Failed to fetch bill contents: ${contentsError.message}`);
  }

  return subjectFromBill(bill, contents);
}

/**
 * 論点分析に使う議題の列を取得する。無ければ null
 *
 * 作成者（写しを含む）は読まない。プロンプトに作成者を渡さないため（D3 §2-2）
 */
export async function findInterviewTopicForAnalysis(topicId: string) {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("interview_topics")
    .select("id, title, body_md, status, closed_at, withdrawn_at")
    .eq("id", topicId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch interview topic: ${error.message}`);
  }

  return data;
}

/** 完了したインタビューを絞る条件 */
type CompletedSessionsFilter = {
  /** この日時までに完了したものだけ（議題: クローズ日時。機能設計 §6-1） */
  completedBefore?: string;
};

/** 対象のインタビュー設定の ID 一覧 */
async function findConfigIdsBySubject(
  subject: InterviewSubjectRef
): Promise<string[]> {
  const supabase = createAdminClient();

  const { data: configs, error: configError } = await supabase
    .from("interview_configs")
    .select("id")
    .eq(subjectColumn(subject), subject.id);

  if (configError) {
    throw new Error(
      `Failed to fetch interview configs: ${configError.message}`
    );
  }

  return (configs ?? []).map((c) => c.id);
}

/**
 * 完了したインタビューの数を数える（議題: 0件なら分析を始めない。機能設計 §6-1）
 */
export async function countCompletedInterviewSessions(
  subject: InterviewSubjectRef,
  { completedBefore }: CompletedSessionsFilter = {}
): Promise<number> {
  const configIds = await findConfigIdsBySubject(subject);
  if (configIds.length === 0) {
    return 0;
  }

  const supabase = createAdminClient();

  let query = supabase
    .from("interview_sessions")
    .select("id", { count: "exact", head: true })
    .in("interview_config_id", configIds)
    .not("completed_at", "is", null);
  if (completedBefore) {
    query = query.lte("completed_at", completedBefore);
  }

  const { count, error } = await query;

  if (error) {
    throw new Error(`Failed to count interview sessions: ${error.message}`);
  }

  return count ?? 0;
}

/** 論点分析の材料にする、完了したインタビューのレポート */
export type CompletedInterviewReport = {
  session_id: string;
  report_id: string;
  role: InterviewReportRoleValue | null;
  role_title: string | null;
  opinions: Array<{
    title: string;
    content: string;
    source_message_id?: string | null;
    source_message_content?: string | null;
  }>;
};

/**
 * 完了済みインタビューセッションのレポート一覧を取得する
 *
 * - reports: 意見が1件以上あるレポートだけ（従来どおり）
 * - completedSessionsCount: 完了したインタビューの数（レポートや意見が無いものも数える）
 */
export async function fetchCompletedInterviewReports(
  subject: InterviewSubjectRef,
  { completedBefore }: CompletedSessionsFilter = {}
): Promise<{
  completedSessionsCount: number;
  reports: CompletedInterviewReport[];
}> {
  const configIds = await findConfigIdsBySubject(subject);

  if (configIds.length === 0) {
    return { completedSessionsCount: 0, reports: [] };
  }

  const supabase = createAdminClient();

  // 完了済みセッションとレポートを取得
  let query = supabase
    .from("interview_sessions")
    .select(
      `
      id,
      interview_report(*)
    `
    )
    .in("interview_config_id", configIds)
    .not("completed_at", "is", null);
  if (completedBefore) {
    query = query.lte("completed_at", completedBefore);
  }

  const { data: sessions, error: sessionsError } = await query;

  if (sessionsError) {
    throw new Error(
      `Failed to fetch interview sessions: ${sessionsError.message}`
    );
  }

  // レポートが存在し、opinions が null でないものだけを返す
  const reports: CompletedInterviewReport[] = [];

  for (const session of sessions) {
    const report = Array.isArray(session.interview_report)
      ? session.interview_report[0]
      : session.interview_report;

    if (report?.opinions) {
      const opinions = Array.isArray(report.opinions)
        ? (report.opinions as CompletedInterviewReport["opinions"])
        : [];

      if (opinions.length > 0) {
        reports.push({
          session_id: session.id,
          report_id: report.id,
          role: report.role,
          role_title: report.role_title,
          opinions,
        });
      }
    }
  }

  return { completedSessionsCount: sessions.length, reports };
}
