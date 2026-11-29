import "server-only";
import { notFound } from "next/navigation";
import {
  type AdminUser,
  requireAdmin,
  requireRole,
} from "@/features/auth/server/lib/auth-server";
import { PLAZA_AUTHOR_ROLES } from "@/features/auth/shared/utils/role";
import { env } from "@/lib/env";

/**
 * AIインタビュー広場の機能フラグ（ADMIN_ENABLE_PLAZA）の確認
 *
 * フラグがオフの間は画面も Server Action も使えないようにする
 * （実装タスク分割 §0「公開までの安全策」。P12 で公開した後も、切り戻すときに効く）。
 */

/** ページ（Server Components）の先頭で呼ぶ。フラグがオフなら 404 にする */
export function notFoundUnlessPlazaEnabled(): void {
  if (!env.plazaEnabled) {
    notFound();
  }
}

/**
 * Server Action の先頭で呼ぶ。議題を出せる人（議員・出馬者）であることを要求する。無ければ throw
 *
 * 「自分の議題か」は議題を読んでから topic-permissions の判定で確かめる。
 */
export async function requirePlazaAuthor(): Promise<AdminUser> {
  if (!env.plazaEnabled) {
    throw new Error("AIインタビュー広場は現在利用できません");
  }
  return requireRole(PLAZA_AUTHOR_ROLES);
}

/**
 * Server Action の先頭で呼ぶ。運営者であることを要求する。無ければ throw
 *
 * 失敗したレポートの再実行に使う（機能設計 §5-2。議員・出馬者は、自分の議題でも再実行できない）。
 */
export async function requirePlazaOperator(): Promise<AdminUser> {
  if (!env.plazaEnabled) {
    throw new Error("AIインタビュー広場は現在利用できません");
  }
  return requireAdmin();
}
