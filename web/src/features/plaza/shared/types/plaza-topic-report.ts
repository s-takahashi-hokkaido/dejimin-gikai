import type { TopicSummarySections } from "@dejimin-gikai/shared/topic-report";
import type { PlazaTopicAuthor, PlazaTopicAuthorSnapshot } from "./plaza-topic";

/**
 * 来訪者に見せる、クローズ済みの議題のレポートの状態（機能設計 §4-7。P10）
 *
 * - completed: 完了したレポートを出す
 * - in_progress: 「レポートを作成中です」（分析が走っている、または始まるのを待っている）
 * - failed: 失敗した版しか無い。来訪者には失敗とは出さず、「作成中」と同じく待ってもらう
 *   （運営者が再実行する。自動の再実行も残っていることがある。P9）
 * - no_responses: クローズ時点で完了した回答が0件。分析しない（「回答なし」）
 */
export type PlazaTopicReportStatus =
  | "completed"
  | "in_progress"
  | "failed"
  | "no_responses";

/**
 * 回答数のバッジ（レポート一覧のカード。機能設計 §4-3）
 *
 * - no_responses: 「回答なし」
 * - insufficient: 「回答数不足」（1〜9件。設計思想 2-9）
 */
export type PlazaTopicResponsesBadge = "no_responses" | "insufficient";

/** レポートの論点（topic_analysis_topics）の代表的な意見 */
export type PlazaReportOpinion = {
  title: string;
  /** AI が要約した意見（個別レポートの opinions の中身）。回答者の発言の原文は出さない */
  content: string;
  /** 本文の引用と同じ「インタビュー#N」の番号。無ければ null */
  refId: number | null;
  /** 個別レポートを公開している（クローズ後・本人と運営者が公開）ならその ID。リンクにする */
  reportId: string | null;
};

/** レポートの論点1つ */
export type PlazaReportTopic = {
  name: string;
  /** 論点の説明（Markdown）。引用のリンクは、公開している個別レポートへ張り替えるか外してある */
  descriptionMd: string;
  opinions: PlazaReportOpinion[];
};

/** 全体サマリ。2節に分けられたら sections、分けられない形ならそのまま */
export type PlazaReportSummary =
  | ({ kind: "sections" } & TopicSummarySections)
  | { kind: "whole"; markdown: string };

/** 議題詳細のレポートの欄（クローズ済みの議題だけ）に出すもの */
export type PlazaTopicReport = {
  status: PlazaTopicReportStatus;
  /**
   * 回答数。完了したレポートなら、そのレポートが材料にした数（intermediate_results.sessions_count）。
   * それ以外は、クローズ時点で完了した回答の数
   */
  responsesCount: number;
  /** 回答数不足（1〜9件）か。完了したレポートでは、本文の最上部に帯を出す */
  insufficient: boolean;
  /** 完了したレポートの中身。完了していなければ null */
  content: {
    summary: PlazaReportSummary | null;
    topics: PlazaReportTopic[];
  } | null;
};

/** SQL 関数 list_closed_plaza_topics の1行（生成した型は列をすべて null にならない型にするが、会派名は null になる） */
export type PlazaReportListRow = PlazaTopicAuthorSnapshot & {
  id: string;
  title: string;
  opened_at: string | null;
  closed_at: string | null;
  responses_count: number;
  report_version_statuses: string[] | null;
  total_count: number;
};

/** レポート一覧（/plaza/reports）のカード1枚分 */
export type PlazaReportListItem = {
  id: string;
  title: string;
  author: PlazaTopicAuthor;
  openedAt: string;
  closedAt: string;
  status: PlazaTopicReportStatus;
  responsesCount: number;
  badge: PlazaTopicResponsesBadge | null;
};
