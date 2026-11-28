/**
 * Next.js cache tags for revalidation
 */
export const CACHE_TAGS = {
  BILLS: "bills",
  COUNCIL_SESSIONS: "council-sessions",
  DIET_SESSIONS: "diet-sessions",
  GENERAL_QUESTIONS: "general-questions",
  INTERVIEW_CONFIGS: "interview-configs",
  /**
   * AIインタビュー広場の議題（一覧・詳細・インタビュー設定・レポート）
   * 管理画面のオープン・クローズ・オープン中の編集と削除で更新される。広場の画面（P5 以降）はこのタグを付けて読む
   */
  PLAZA_TOPICS: "plaza-topics",
  PUBLIC_INTERVIEW_REPORTS: "public-interview-reports",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

export const ALL_CACHE_TAGS = Object.values(CACHE_TAGS);
