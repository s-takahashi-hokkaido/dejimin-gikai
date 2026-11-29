import {
  type AdminRole,
  isAllowedRole,
  PLAZA_AUTHOR_ROLES,
} from "@/features/auth/shared/utils/role";
import type { TopicStatus } from "../types/plaza-topic";

/**
 * AIインタビュー広場の議題の権限判定（機能設計 §5-2）
 *
 * Server Action とページの先頭で使う。画面のボタンを消すだけでは、Server Action を直接呼ばれると防げないため。
 */

/** 操作する人 */
export type TopicActor = {
  id: string;
  role: AdminRole;
};

/** 判定に使う議題の情報 */
export type TopicAccessTarget = {
  authorUserId: string | null;
  status: TopicStatus;
};

/**
 * 判定に使う、議題の外の情報
 *
 * 「回答が始まった」は、その議題のインタビュー設定にインタビューセッションが1件でもあること
 * （機能設計 §3。完了を待たない）。
 */
export type TopicResponseState = {
  hasResponses: boolean;
};

/**
 * 作成者が編集・削除できる状態（機能設計 §3）
 *
 * 下書きと、回答が始まる前のオープン中の議題。クローズした議題は変えられない。
 * 回答が始まったら、オープン中でも変えられない（設計思想 2-7）。
 */
export const TOPIC_MUTABLE_STATUSES: readonly TopicStatus[] = ["draft", "open"];

/** 議題を出せるロールか（議員と出馬者。運営者は出せない。K3） */
export function canCreateTopic(role: AdminRole): boolean {
  return isAllowedRole(role, PLAZA_AUTHOR_ROLES);
}

/**
 * 失敗したレポートの生成を再実行できるか（運営者だけ。機能設計 §5-2）
 *
 * 作成者（議員・出馬者）は、自分の議題でも再実行できない。レポートを作り直す経路を作成者に開かないため（設計思想 2-5）。
 */
export function canRetryTopicReport(role: AdminRole): boolean {
  return role === "admin";
}

/** 自分の議題か。作成者のアカウントが削除された議題は、誰の議題でもない */
export function isOwnTopic(
  actor: TopicActor,
  topic: TopicAccessTarget
): boolean {
  return topic.authorUserId !== null && topic.authorUserId === actor.id;
}

/**
 * 議題を閲覧できるか
 *
 * 運営者は全員の議題を見られる。議員・出馬者は、自分の議題と、ほかの人のオープン中・クローズ済みの議題を見られる。
 * ほかの人の下書きは見えない（K1）。
 */
export function canViewTopic(
  actor: TopicActor,
  topic: TopicAccessTarget
): boolean {
  if (actor.role === "admin") {
    return true;
  }
  if (isOwnTopic(actor, topic)) {
    return true;
  }
  return topic.status !== "draft";
}

/** 回答の閲覧の判定に使う議題の情報 */
export type TopicResponsesAccessTarget = TopicAccessTarget & {
  /** 運営者が取り下げた日時（P11）。取り下げていなければ null */
  withdrawnAt: string | null;
};

/**
 * 議題の回答（会話ログと個別レポートを含む）を読めるか（K1）
 *
 * 管理画面にログインできる全ロール（議員・出馬者・運営者）が、ほかの人の議題の回答も、オープン中から読める。
 * 読めるだけで、ほかの人の議題を操作できるようにはならない（操作の判定は validateTopicAuthor などが別に行う）。
 *
 * - 下書きには回答が無いので、自分の下書きでも読めない。ほかの人の下書きは、議題そのものが見えない（canViewTopic）
 * - 取り下げた議題の回答は、運営者だけが読める（議員・出馬者は、作成者本人も読めない）
 */
export function canViewTopicResponses(
  actor: TopicActor,
  topic: TopicResponsesAccessTarget
): boolean {
  if (!canViewTopic(actor, topic) || topic.status === "draft") {
    return false;
  }
  if (topic.withdrawnAt !== null) {
    return actor.role === "admin";
  }
  return true;
}

/**
 * 議題のレポート（論点分析）を管理画面で読めるか
 *
 * レポートは回答の要約なので、回答を読める人と同じにする（canViewTopicResponses）。
 * ふだんは全ロールが、ほかの人の議題のレポートも読める（K1）。取り下げた議題のレポートは、運営者だけが読める（P11）。
 * レポートはクローズした議題にしか無い（クローズ前は、読み込む側がレポートの欄を出さない）。
 */
export function canViewTopicReport(
  actor: TopicActor,
  topic: TopicResponsesAccessTarget
): boolean {
  return canViewTopicResponses(actor, topic);
}

/**
 * 自分の議題を作成者として操作できる人か。できなければ理由を返す
 *
 * ロールは操作する時点のものを見る。出馬者が当選して議員になっても、自分の議題をそのまま操作できる（K8）。
 */
export function validateTopicAuthor(
  actor: TopicActor,
  topic: TopicAccessTarget,
  verb: string
): string | null {
  if (!canCreateTopic(actor.role)) {
    return `議題を${verb}できるのは議員と出馬者だけです`;
  }
  if (!isOwnTopic(actor, topic)) {
    return `自分の議題だけ${verb}できます`;
  }
  return null;
}

/** 作成者として変更（編集・削除）できるか。できなければ理由を返す */
function validateAuthorMutation(
  actor: TopicActor,
  topic: TopicAccessTarget,
  { hasResponses }: TopicResponseState,
  verb: string
): string | null {
  const denied = validateTopicAuthor(actor, topic, verb);
  if (denied) {
    return denied;
  }
  if (!TOPIC_MUTABLE_STATUSES.includes(topic.status)) {
    return `クローズした議題は${verb}できません`;
  }
  if (hasResponses) {
    return `回答が始まった議題は${verb}できません`;
  }
  return null;
}

/** 議題を編集できるか。できなければ理由を返す（できるなら null） */
export function validateTopicEdit(
  actor: TopicActor,
  topic: TopicAccessTarget,
  state: TopicResponseState
): string | null {
  return validateAuthorMutation(actor, topic, state, "編集");
}

/** 議題を削除できるか。できなければ理由を返す（できるなら null） */
export function validateTopicDeletion(
  actor: TopicActor,
  topic: TopicAccessTarget,
  state: TopicResponseState
): string | null {
  return validateAuthorMutation(actor, topic, state, "削除");
}

export function canEditTopic(
  actor: TopicActor,
  topic: TopicAccessTarget,
  state: TopicResponseState
): boolean {
  return validateTopicEdit(actor, topic, state) === null;
}

export function canDeleteTopic(
  actor: TopicActor,
  topic: TopicAccessTarget,
  state: TopicResponseState
): boolean {
  return validateTopicDeletion(actor, topic, state) === null;
}
