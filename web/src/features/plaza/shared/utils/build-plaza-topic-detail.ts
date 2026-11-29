import type {
  PlazaTopicDetail,
  PlazaTopicDetailRow,
  PlazaTopicStatus,
} from "../types/plaza-topic";
import { plazaTopicAuthorFromSnapshot } from "./format-plaza-topic-author";

/** 来訪者に見せる状態。repository の絞り込みにも使う */
export const PLAZA_VISIBLE_TOPIC_STATUSES = [
  "open",
  "closed",
] as const satisfies readonly PlazaTopicStatus[];

function parseVisibleStatus(status: string): PlazaTopicStatus | null {
  return (PLAZA_VISIBLE_TOPIC_STATUSES as readonly string[]).includes(status)
    ? (status as PlazaTopicStatus)
    : null;
}

/**
 * interview_topics の1行を、議題詳細に出す形にする。来訪者に見せない議題なら null（404 にする）
 *
 * 見せないのは、下書き・取り下げ済み・作成者の写しが無い議題（機能設計 §3、設計思想 2-2）。
 * repository でも下書きと取り下げ済みを除いて引くが、どこから行が来てもここで同じ判定になるようにする。
 * オープン日時・締め切りが無い行（CHECK 制約で起きない）も見せない。
 */
export function toPlazaTopicDetail(
  row: PlazaTopicDetailRow
): PlazaTopicDetail | null {
  const status = parseVisibleStatus(row.status);
  if (!status || row.withdrawn_at !== null) return null;

  const author = plazaTopicAuthorFromSnapshot(row);
  if (!author || !row.opened_at || !row.closes_at) return null;

  return {
    id: row.id,
    title: row.title,
    bodyMd: row.body_md,
    author,
    status,
    openedAt: row.opened_at,
    closesAt: row.closes_at,
    closedAt: status === "closed" ? row.closed_at : null,
  };
}

/** 回答を受け付けている議題か。開始ボタンを出すかどうかに使う（受付の可否は状態が正。期限ではない） */
export function plazaTopicAcceptsResponses(
  topic: Pick<PlazaTopicDetail, "status">
): boolean {
  return topic.status === "open";
}
