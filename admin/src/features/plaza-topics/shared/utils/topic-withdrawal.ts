import type { TopicStatus } from "../types/plaza-topic";
import type { TopicActor } from "./topic-permissions";

/**
 * 運営者による議題の取り下げ（P11。機能設計 §5-2、設計思想 1-3）
 *
 * 問題のある議題（とそのレポート）を、来訪者の画面から取り下げる。運営者だけができる。
 * 作成者は、自分の議題でも取り下げ・非公開化できない（不利な結果を隠す経路を作らない。設計思想 2-5）。
 *
 * - オープン中の議題は、取り下げると同時にクローズする（closed_reason: withdrawn）。作成者の1枠が空く
 * - クローズ済みの議題は、状態はそのまま取り下げの印を付ける
 * - 取り下げは取り消せない。理由は必須で、変更履歴にも実行者と一緒に残る
 *
 * 同じ規則を DB でも守っている（取り下げた議題は必ずクローズ済み・取り下げの日時と理由は変えられない）。
 */

/** 取り下げの理由の上限（文字数） */
export const TOPIC_WITHDRAWAL_REASON_MAX_LENGTH = 500;

export type TopicWithdrawalReasonValidation =
  | { ok: true; value: string }
  | { ok: false; error: string };

/**
 * 取り下げの理由を確かめて整える（必須）
 *
 * 改行コードを LF にそろえ、前後の空白を除く。Server Action では、画面から何が送られてきても安全なように、型から確かめる。
 */
export function normalizeTopicWithdrawalReason(
  reason: unknown
): TopicWithdrawalReasonValidation {
  if (typeof reason !== "string") {
    return { ok: false, error: "入力の形式が正しくありません" };
  }
  const value = reason.replace(/\r\n?/g, "\n").trim();
  if (value === "") {
    return { ok: false, error: "取り下げの理由を入力してください" };
  }
  if (value.length > TOPIC_WITHDRAWAL_REASON_MAX_LENGTH) {
    return {
      ok: false,
      error: `取り下げの理由は${TOPIC_WITHDRAWAL_REASON_MAX_LENGTH}文字以内で入力してください`,
    };
  }
  return { ok: true, value };
}

/** 取り下げの判定に使う議題の情報 */
export type TopicWithdrawalTarget = {
  status: TopicStatus;
  /** 運営者が取り下げた日時。取り下げていなければ null */
  withdrawnAt: string | null;
};

/** 議題を取り下げられるロールか（運営者だけ。機能設計 §5-2） */
export function canWithdrawTopics(role: TopicActor["role"]): boolean {
  return role === "admin";
}

/**
 * 議題を取り下げられるか。できなければ理由を返す（できるなら null）
 *
 * 下書きは来訪者に公開していないので、取り下げの対象にしない（DB の CHECK 制約でも止める）。
 */
export function validateTopicWithdrawal(
  actor: TopicActor,
  topic: TopicWithdrawalTarget
): string | null {
  if (!canWithdrawTopics(actor.role)) {
    return "議題を取り下げられるのは運営者だけです";
  }
  if (topic.withdrawnAt !== null) {
    return "この議題はすでに取り下げています";
  }
  if (topic.status === "draft") {
    return "下書きは公開していないため、取り下げられません";
  }
  return null;
}

/** 取り下げるときに議題に書き込む値（状態ごと） */
export type TopicWithdrawalRecords = {
  /** オープン中の議題に書き込む値。取り下げと同時にクローズする */
  open: {
    status: "closed";
    closed_at: string;
    closed_reason: "withdrawn";
    withdrawn_at: string;
    withdrawn_reason: string;
  };
  /** クローズ済みの議題に書き込む値。クローズの日時と理由はそのまま */
  closed: {
    withdrawn_at: string;
    withdrawn_reason: string;
  };
};

/**
 * 取り下げるときに書き込む値を、状態ごとに作る
 *
 * どちらを書くかは、書き込むときの議題の状態で決まる（読んでから書くまでの間に、作成者のクローズや
 * 期限切れの自動クローズが起きうるので、repository が状態を条件に書き分ける）。
 * オープン中の議題は、取り下げた日時にクローズする（DB の CHECK 制約 interview_topics_withdrawn_close_matches_withdrawal）。
 *
 * @param reason normalizeTopicWithdrawalReason で整えた理由
 */
export function buildTopicWithdrawalRecords(
  reason: string,
  withdrawnAt: Date
): TopicWithdrawalRecords {
  const at = withdrawnAt.toISOString();
  return {
    open: {
      status: "closed",
      closed_at: at,
      closed_reason: "withdrawn",
      withdrawn_at: at,
      withdrawn_reason: reason,
    },
    closed: { withdrawn_at: at, withdrawn_reason: reason },
  };
}
