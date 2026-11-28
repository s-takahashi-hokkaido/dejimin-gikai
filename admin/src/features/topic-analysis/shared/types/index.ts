import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";
import type { Database } from "@dejimin-gikai/supabase";

// DB Row types
export type TopicAnalysisVersion =
  Database["public"]["Tables"]["topic_analysis_versions"]["Row"];
export type TopicAnalysisVersionInsert =
  Database["public"]["Tables"]["topic_analysis_versions"]["Insert"];
export type TopicAnalysisTopic =
  Database["public"]["Tables"]["topic_analysis_topics"]["Row"];
export type TopicAnalysisTopicInsert =
  Database["public"]["Tables"]["topic_analysis_topics"]["Insert"];
export type TopicAnalysisClassification =
  Database["public"]["Tables"]["topic_analysis_classifications"]["Row"];
export type TopicAnalysisClassificationInsert =
  Database["public"]["Tables"]["topic_analysis_classifications"]["Insert"];

// representative_opinions JSONB structure
export type RepresentativeOpinion = {
  session_id: string;
  opinion_title: string;
  opinion_content: string;
  source_message_content?: string | null;
  ref_id?: number | null;
};

// intermediate_results JSONB structure
export type IntermediateResults = {
  step1_raw_topics: string[];
  step2_merged_topics: string[];
  step3_classifications: Array<{
    interview_report_id: string;
    opinion_index: number;
    topic_names: string[];
  }>;
  opinions_count: number;
  sessions_count: number;
};

/** 回答者の属性（interview_report.role） */
export type InterviewReportRoleValue =
  Database["public"]["Enums"]["interview_report_role_enum"];

// Flat opinion for pipeline processing
export type FlatOpinion = {
  interview_report_id: string;
  session_id: string;
  opinion_index: number;
  title: string;
  content: string;
  source_message_id?: string | null;
  source_message_content?: string | null;
  /**
   * 回答者の属性（interview_report.role・role_title）。議題の step4・step5 で「立場」として使う（D3 §6-1）。
   * 追加前に保存された phase_data には無いので任意にする
   */
  role?: InterviewReportRoleValue | null;
  role_title?: string | null;
};

/**
 * 論点分析のプロンプトに渡す対象（議案か議題か）
 *
 * InterviewSubject（D2 §4）のうち、分析で使うものだけ。
 * 議案は従来どおりタイトルと要約を、議題は問いと本文を使う（D3 §2-1）。
 */
export type AnalysisSubject = Pick<
  InterviewSubject,
  "ref" | "title" | "summary" | "bodyMd"
>;

// フェーズ間データ受け渡し用
export type PhaseData = {
  flat_opinions?: FlatOpinion[];
  /** 対象のタイトル（議案: bill_contents(normal).title ?? bills.name ／ 議題: 問い） */
  subject_title?: string;
  /** 対象の要約（議案: bill_contents(normal).summary ／ 議題: 空文字） */
  subject_summary?: string;
  /** 対象の本文。議題だけが持つ（議案のプロンプトは本文を使わない） */
  subject_body_md?: string;
  /**
   * 旧名（subject_title に改める前）。改める前に保存された、実行中のバージョンを読むためだけに残す（D2 §6-5）。
   * 新しく書き込まない
   */
  bill_title?: string;
  /** 旧名（subject_summary に改める前）。読むためだけに残す */
  bill_summary?: string;
  valid_session_ids?: string[];
  raw_topics?: string[];
  merged_topic_names?: string[];
  /**
   * 完了したインタビューの数
   * - 議案: 意見が1件以上あるレポートの数（従来どおり）
   * - 議題: クローズ時点で完了したインタビューの数（意見が0件のものも数える。回答数不足の判定に使う。D3 §7）
   */
  sessions_count?: number;
  opinions_count?: number;
  classifications?: Array<{
    interview_report_id: string;
    opinion_index: number;
    topic_names: string[];
  }>;
};
