import { resolveTopicReportState } from "@dejimin-gikai/shared/topic-report";
import type {
  PlazaReportListItem,
  PlazaReportListRow,
} from "../types/plaza-topic-report";
import {
  plazaTopicReportStatus,
  plazaTopicResponsesBadge,
} from "./build-plaza-topic-report";
import { plazaTopicAuthorFromSnapshot } from "./format-plaza-topic-author";

/**
 * SQL 関数 list_closed_plaza_topics の1行を、レポート一覧（/plaza/reports）のカード1枚分にする（機能設計 §4-3。P10）
 *
 * カードには、回答数と、0件なら「回答なし」、1〜9件なら「回答数不足」のバッジを出す（設計思想 2-9）。
 * レポートの状態は、議題詳細と同じ resolveTopicReportState で決める（バージョンの状態は新しい順に入っている）。
 *
 * 作成者の名前が無い行・オープン日時やクローズ日時が無い行（CHECK 制約で起きない）は出さない（null を返す）。
 * 議題を出す画面では作成者を必ず出す（設計思想 2-2）。
 */
export function toPlazaReportListItem(
  row: PlazaReportListRow
): PlazaReportListItem | null {
  const author = plazaTopicAuthorFromSnapshot(row);
  if (!author || !row.opened_at || !row.closed_at) return null;

  const status = plazaTopicReportStatus(
    resolveTopicReportState({
      topicStatus: "closed",
      completedResponsesCount: row.responses_count,
      // 状態の判定には ID を使わない（完了した版の中身は、議題詳細で読む）
      versions: (row.report_version_statuses ?? []).map((status, index) => ({
        id: String(index),
        status,
      })),
    })
  );
  if (!status) return null;

  const responsesCount = status === "no_responses" ? 0 : row.responses_count;

  return {
    id: row.id,
    title: row.title,
    author,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    status,
    responsesCount,
    badge: plazaTopicResponsesBadge(status, responsesCount),
  };
}
