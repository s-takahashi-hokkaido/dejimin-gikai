import { formatDateWithWeekday } from "@/lib/utils/date";
import type { PlazaTopicDetail } from "../types/plaza-topic";

/**
 * 議題詳細に出す受付の日付
 *
 * - オープン中: 「2026年12月28日(月) 締め切り」（一覧のカードと同じ書き方）
 * - クローズ済み: 「2026年12月20日(日) に受付終了」。期限より前に作成者がクローズすることもあるので、締め切りではなくクローズした日を出す
 *
 * 日付が読めなければ、日付を省いた文にする。
 */
export function formatPlazaTopicSchedule(
  topic: Pick<PlazaTopicDetail, "status" | "closesAt" | "closedAt">
): string {
  if (topic.status === "open") {
    const closesOn = formatDateWithWeekday(topic.closesAt);
    return closesOn ? `${closesOn} 締め切り` : "受付中";
  }

  const closedOn = topic.closedAt ? formatDateWithWeekday(topic.closedAt) : "";
  return closedOn ? `${closedOn} に受付終了` : "受付終了";
}

/**
 * レポートに出す実施期間（オープンした日からクローズした日まで。機能設計 §4-7）
 *
 * 例: 「2026年11月1日(日)〜2026年11月20日(金)」。どちらかの日付が読めなければ、読める方だけを出す
 */
export function formatPlazaTopicPeriod({
  openedAt,
  closedAt,
}: {
  openedAt: string;
  closedAt: string | null;
}): string {
  const openedOn = formatDateWithWeekday(openedAt);
  const closedOn = closedAt ? formatDateWithWeekday(closedAt) : "";
  if (openedOn && closedOn) return `${openedOn}〜${closedOn}`;
  if (openedOn) return `${openedOn}〜`;
  return closedOn ? `〜${closedOn}` : "";
}
