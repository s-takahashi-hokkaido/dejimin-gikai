import type { TopicAuthor, TopicStatus } from "../types/plaza-topic";
import {
  type TopicAccessTarget,
  type TopicActor,
  validateTopicAuthor,
} from "./topic-permissions";

/**
 * 議題のオープン・クローズ（機能設計 §3、設計思想 2-3・2-6）
 *
 * 状態は 下書き → オープン → クローズ の順にしか進まない。逆と飛ばしは無く、再オープンもしない。
 * 同じ規則を DB のトリガー（guard_interview_topic_update）でも守っている。
 */

/** オープンから自動クローズまでの日数（設定値。実装タスク分割 §1） */
export const TOPIC_AUTO_CLOSE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** 状態ごとに、次に進める状態 */
const TOPIC_STATUS_TRANSITIONS: Record<TopicStatus, readonly TopicStatus[]> = {
  draft: ["open"],
  open: ["closed"],
  closed: [],
};

/** from から to へ状態を進められるか */
export function canTransitionTopicStatus(
  from: TopicStatus,
  to: TopicStatus
): boolean {
  return TOPIC_STATUS_TRANSITIONS[from].includes(to);
}

/** 自動クローズの期限（オープンから TOPIC_AUTO_CLOSE_DAYS 日後） */
export function computeTopicClosesAt(openedAt: Date): Date {
  return new Date(openedAt.getTime() + TOPIC_AUTO_CLOSE_DAYS * DAY_MS);
}

/** 公開した議題（オープン・クローズ）は本文が要る（DB の CHECK 制約 interview_topics_published_requires_body） */
export function requiresTopicBody(status: TopicStatus): boolean {
  return status !== "draft";
}

/** オープン中の議題がすでにあるときの理由（アプリでの判定と、DB で同時に止めたときの両方で使う） */
export const TOPIC_ALREADY_OPEN_MESSAGE =
  "すでにオープン中の議題があります。クローズしてから次の議題をオープンしてください";

/** オープンの判定に使う、議題の外の情報 */
export type TopicOpenContext = {
  /** 操作する人に、オープン中の議題がすでにあるか（1人1つ。設計思想 2-3） */
  hasOpenTopic: boolean;
  /** インタビュー設定の中身。設定がまだ無ければ null */
  interviewConfig: { themesCount: number; questionsCount: number } | null;
};

/** オープンの判定に使う議題の情報 */
export type TopicOpenTarget = TopicAccessTarget & { bodyMd: string };

/** 議題をオープンできるか。できなければ理由を返す（できるなら null） */
export function validateTopicOpen(
  actor: TopicActor,
  topic: TopicOpenTarget,
  { hasOpenTopic, interviewConfig }: TopicOpenContext
): string | null {
  const denied = validateTopicAuthor(actor, topic, "オープン");
  if (denied) {
    return denied;
  }
  if (!canTransitionTopicStatus(topic.status, "open")) {
    return topic.status === "closed"
      ? "クローズした議題は再オープンできません"
      : "この議題はすでにオープンしています";
  }
  if (hasOpenTopic) {
    return TOPIC_ALREADY_OPEN_MESSAGE;
  }
  if (topic.bodyMd.trim() === "") {
    return "本文を書いてからオープンしてください";
  }
  if (!interviewConfig || interviewConfig.themesCount === 0) {
    return "インタビュー設定のテーマを作ってからオープンしてください";
  }
  if (interviewConfig.questionsCount === 0) {
    return "インタビューの質問を作ってからオープンしてください";
  }
  return null;
}

/** 議題をクローズできるか。できなければ理由を返す（できるなら null） */
export function validateTopicClose(
  actor: TopicActor,
  topic: TopicAccessTarget
): string | null {
  const denied = validateTopicAuthor(actor, topic, "クローズ");
  if (denied) {
    return denied;
  }
  if (!canTransitionTopicStatus(topic.status, "closed")) {
    return topic.status === "closed"
      ? "この議題はすでにクローズしています"
      : "オープン中の議題だけクローズできます";
  }
  return null;
}

/** オープンするときに議題に書き込む値 */
export type TopicOpenRecord = {
  status: "open";
  opened_at: string;
  closes_at: string;
  author_display_name: string;
  author_role: "legislator" | "candidate";
  author_faction_name: string | null;
};

export type TopicOpenRecordResult =
  | { ok: true; value: TopicOpenRecord }
  | { ok: false; error: string };

/**
 * オープンするときに書き込む値を作る
 *
 * オープン日時・期限に加えて、オープン時点の作成者の名前・ロール・会派名を写す（K7）。
 * 写しのロールと会派は admin_profiles と同じ規則にそろえる（議員は会派あり、出馬者は会派なし。
 * DB の CHECK 制約 interview_topics_author_snapshot_role）。
 *
 * @param author 作成者の現在のプロフィール（下書きの議題の author）
 */
export function buildTopicOpenRecord(
  author: TopicAuthor | null,
  openedAt: Date
): TopicOpenRecordResult {
  const displayName = author?.displayName.trim() ?? "";
  if (!author || displayName === "") {
    return { ok: false, error: "作成者のプロフィールが見つかりません" };
  }

  const base = {
    status: "open" as const,
    opened_at: openedAt.toISOString(),
    closes_at: computeTopicClosesAt(openedAt).toISOString(),
    author_display_name: displayName,
  };

  if (author.role === "legislator") {
    if (!author.factionName) {
      return {
        ok: false,
        error:
          "会派が登録されていないため、オープンできません。運営者に会派の登録を依頼してください",
      };
    }
    return {
      ok: true,
      value: {
        ...base,
        author_role: "legislator",
        author_faction_name: author.factionName,
      },
    };
  }
  if (author.role === "candidate") {
    return {
      ok: true,
      value: { ...base, author_role: "candidate", author_faction_name: null },
    };
  }
  return { ok: false, error: "議題をオープンできるのは議員と出馬者だけです" };
}

/** 作成者がクローズするときに議題に書き込む値 */
export type TopicManualCloseRecord = {
  status: "closed";
  closed_at: string;
  closed_reason: "manual";
};

/** 作成者がクローズするときに議題に書き込む値を作る（期限切れの自動クローズは buildTopicExpiredCloseRecord） */
export function buildTopicManualCloseRecord(
  closedAt: Date
): TopicManualCloseRecord {
  return {
    status: "closed",
    closed_at: closedAt.toISOString(),
    closed_reason: "manual",
  };
}

/**
 * 期限切れで自動クローズする議題か（オープン中で、期限 closes_at を過ぎている。設計思想 2-10）
 *
 * 期限ちょうども期限切れとする（DB の CHECK 制約 interview_topics_expired_after_deadline は closed_at >= closes_at）。
 */
export function isTopicExpired(
  topic: { status: string; closesAt: string | null },
  now: Date
): boolean {
  if (topic.status !== "open" || topic.closesAt === null) {
    return false;
  }
  return Date.parse(topic.closesAt) <= now.getTime();
}

/** 期限切れで自動クローズするときに議題に書き込む値 */
export type TopicExpiredCloseRecord = {
  status: "closed";
  closed_at: string;
  closed_reason: "expired";
};

/**
 * 期限切れで自動クローズするときに議題に書き込む値を作る
 *
 * クローズの日時は、期限ではなく実際にクローズした時刻にする。期限から定期実行（毎日）までの間も
 * 議題はオープンのままで回答を受け付けているので、その間に完了した回答もレポートに含めるため
 * （分析の対象は completed_at <= closed_at。機能設計 §6-1）。
 */
export function buildTopicExpiredCloseRecord(
  closedAt: Date
): TopicExpiredCloseRecord {
  return {
    status: "closed",
    closed_at: closedAt.toISOString(),
    closed_reason: "expired",
  };
}
