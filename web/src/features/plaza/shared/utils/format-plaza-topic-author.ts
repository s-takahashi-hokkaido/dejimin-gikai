import type {
  PlazaTopicAuthor,
  PlazaTopicAuthorRole,
} from "../types/plaza-topic";

const ROLE_LABELS: Record<PlazaTopicAuthorRole, string> = {
  legislator: "議員",
  candidate: "候補者",
};

/** 写しのロールの文字列を読む。議員・候補者のどちらでもなければ null */
export function parsePlazaTopicAuthorRole(
  role: string | null
): PlazaTopicAuthorRole | null {
  return role === "legislator" || role === "candidate" ? role : null;
}

/**
 * 作成者の所属の表示。会派があれば会派名、候補者は「候補者」
 *
 * 議員は必ず会派を持つ（CHECK 制約）が、無ければ「議員」と出す。
 */
export function plazaTopicAuthorAffiliation(
  author: PlazaTopicAuthor
): string | null {
  if (author.role === "candidate") return ROLE_LABELS.candidate;
  if (author.factionName) return author.factionName;
  return author.role ? ROLE_LABELS[author.role] : null;
}

/**
 * 作成者を「名前（会派）」の形にする。候補者は「名前（候補者）」
 *
 * 議題を出す画面では、作成者を必ず出す（設計思想 2-2。記名が唯一の歯止め）。
 */
export function formatPlazaTopicAuthor(author: PlazaTopicAuthor): string {
  const affiliation = plazaTopicAuthorAffiliation(author);
  return affiliation
    ? `${author.displayName}（${affiliation}）`
    : author.displayName;
}
