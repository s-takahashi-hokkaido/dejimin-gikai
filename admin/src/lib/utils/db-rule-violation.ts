/**
 * DB のトリガー・関数が業務ルールで止めたときの SQLSTATE
 *
 * errcode を指定せずに raise exception すると P0001 になる。AIインタビュー広場のトリガー・関数
 * （マイグレーション 20261128090000）は、利用者に見せてよい日本語のメッセージで P0001 を返す。
 */
export const DB_RULE_VIOLATION_CODE = "P0001" as const;

type DbError = { code?: string | null; message: string };

/**
 * DB が業務ルールで止めたエラーか（そうなら message をそのまま利用者に見せてよい）
 *
 * 絞り込みの型を code まで含めておく。単に `error is T` にすると、false の側で T が除かれ、
 * 続く `if (error)` で error が never になってしまう。
 */
export function isDbRuleViolation<T extends DbError>(
  error: T | null | undefined
): error is T & { code: typeof DB_RULE_VIOLATION_CODE } {
  return error?.code === DB_RULE_VIOLATION_CODE;
}
