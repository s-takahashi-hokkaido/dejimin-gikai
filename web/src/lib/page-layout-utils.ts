import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";

/**
 * ページレイアウトに関するユーティリティ
 *
 * TOP・議案一覧・議案詳細などは「メインページ」として扱い、
 * - DifficultySelectorを表示
 * - チャットサイドバー用のオフセットレイアウトを使用
 */

/** メインページ（TOP、議案一覧、議案詳細）かどうかを判定 */
export function isMainPage(pathname: string): boolean {
  // トップページ
  if (pathname === "/") return true;
  // 議案一覧ページ
  if (pathname === "/bills") return true;
  // 議案詳細ページ（/bills/[id]）- サブパスは除外
  if (/\/bills\/[^/]+$/.test(pathname)) return true;
  return false;
}

/** インタビューチャットページかどうかを判定 */
export function isInterviewPage(pathname: string): boolean {
  // /bills/[id]/interview/chat と、AIインタビュー広場の /plaza/[topicId]/interview/chat
  return /\/(bills|plaza)\/[^/]+\/interview\/chat$/.test(pathname);
}

/** インタビューセクション（LP・チャット含む）かどうかを判定 */
export function isInterviewSection(pathname: string): boolean {
  // /bills/[id]/interview 以下すべてと、/plaza/[topicId]/interview 以下すべて
  return /\/(bills|plaza)\/[^/]+\/interview(\/|$)/.test(pathname);
}

/**
 * インタビューのページの URL から、インタビューの対象を読む。インタビューのページでなければ null
 *
 * 議案は /bills/[id]/...（プレビューの /preview/bills/[id]/... を含む）、
 * 議題は /plaza/[topicId]/interview/...。ID の形は確かめない（画面の遷移先を作るためだけに使う）
 */
export function extractInterviewSubjectFromPath(
  pathname: string
): InterviewSubjectRef | null {
  const topicMatch = pathname.match(/^\/plaza\/([^/]+)\/interview(\/|$)/);
  if (topicMatch) {
    return { kind: "topic", id: topicMatch[1] };
  }
  const billId = extractBillIdFromPath(pathname);
  return billId ? { kind: "bill", id: billId } : null;
}

/** インタビューページからbillIdを抽出 */
export function extractBillIdFromPath(pathname: string): string | null {
  const match = pathname.match(/\/bills\/([^/]+)/);
  return match ? match[1] : null;
}
