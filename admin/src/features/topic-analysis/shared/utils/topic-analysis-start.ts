/**
 * 議題の論点分析（レポート）を始めてよいかの判定（P9。機能設計 §2 の決定 5・24、§6-1）
 *
 * 分析は、作成者の手動クローズ・期限切れの自動クローズ・失敗後の自動再実行・運営者の再実行から始まる。
 * どの経路でも、作成中・完了のバージョンがある議題には次のバージョンを作らない
 * （DB の部分ユニークインデックス topic_analysis_versions_one_active_per_interview_topic でも止める）。
 */

/** 失敗したときに自動で再実行する回数（設定値。K9） */
export const TOPIC_ANALYSIS_AUTO_RETRIES = 2;

/** 自動で試す回数の上限（最初の1回と、自動の再実行） */
export const TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS = 1 + TOPIC_ANALYSIS_AUTO_RETRIES;

/**
 * 作成中のまま進まなくなったとみなすまでの時間（分）
 *
 * サーバーの再起動などで分析が途中で止まると、バージョンが作成中のまま残り、次のバージョンも作れなくなる。
 * 定期実行（cron）は、これより長く更新の無い作成中のバージョンを失敗として扱い、再実行に回す。
 * 1つのステップ（LLM の呼び出しのまとまり）の間は更新が無いので、それより十分に長くする。
 */
export const TOPIC_ANALYSIS_STALE_MINUTES = 120;

/** 進まなくなったバージョンを失敗にするときの理由 */
export const TOPIC_ANALYSIS_STALE_MESSAGE = `${TOPIC_ANALYSIS_STALE_MINUTES}分以上進まなかったため、失敗として扱いました（サーバーの再起動などで止まった可能性があります）`;

/**
 * 分析の始め方
 *
 * - auto: クローズ（手動・自動）・自動の再実行・定期実行の拾い直し。試した回数の上限がある
 * - manual: 運営者の再実行（自動の再実行を使い切った後など）。上限は無い。
 *   失敗してもその場では作り直さないが、試した回数が自動の上限に満たなければ、定期実行が拾い直す
 */
export type TopicAnalysisStartMode = "auto" | "manual";

/** 判定の結果 */
export type TopicAnalysisStartDecision =
  /** 新しいバージョンを作って始める */
  | "start"
  /** 作成中のバージョンがある（二重に走らせない） */
  | "in_progress"
  /** 完了したバージョンがある（作り直さない。設計思想 2-5） */
  | "already_completed"
  /** 自動で試す回数を使い切った。運営者の再実行を待つ */
  | "attempts_exhausted";

/** 分析のバージョンの状態（topic_analysis_versions.status） */
type VersionLike = { status: string };

/** 議題の分析を始めてよいか */
export function decideTopicAnalysisStart(
  versions: readonly VersionLike[],
  mode: TopicAnalysisStartMode
): TopicAnalysisStartDecision {
  if (versions.some((version) => version.status === "completed")) {
    return "already_completed";
  }
  if (versions.some((version) => version.status !== "failed")) {
    return "in_progress";
  }
  if (mode === "auto" && versions.length >= TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS) {
    return "attempts_exhausted";
  }
  return "start";
}

/** 作成中のまま進まなくなったバージョンか（更新から TOPIC_ANALYSIS_STALE_MINUTES 分以上たった、作成中のもの） */
export function isTopicAnalysisVersionStale(
  version: { status: string; updated_at: string },
  now: Date
): boolean {
  if (version.status !== "pending" && version.status !== "running") {
    return false;
  }
  return (
    now.getTime() - Date.parse(version.updated_at) >=
    TOPIC_ANALYSIS_STALE_MINUTES * 60 * 1000
  );
}
