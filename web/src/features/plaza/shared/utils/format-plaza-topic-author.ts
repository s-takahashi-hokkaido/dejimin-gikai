import type {
  PlazaTopicAuthor,
  PlazaTopicAuthorRole,
  PlazaTopicAuthorSnapshot,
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
 * 議題の行の写し（author_*）から、作成者を作る
 *
 * 名前が無い（空白だけを含む）なら null。議題を出す画面では作成者を必ず出す（設計思想 2-2）ので、
 * 呼び出し側はその議題を出さない。公開した議題は写しを必ず持つ（CHECK 制約）ので、実際には起きない。
 */
export function plazaTopicAuthorFromSnapshot(
  snapshot: PlazaTopicAuthorSnapshot
): PlazaTopicAuthor | null {
  const displayName = snapshot.author_display_name?.trim();
  if (!displayName) return null;

  return {
    displayName,
    role: parsePlazaTopicAuthorRole(snapshot.author_role),
    factionName: snapshot.author_faction_name || null,
  };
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
