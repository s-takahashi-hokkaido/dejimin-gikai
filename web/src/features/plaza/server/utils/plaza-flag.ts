import "server-only";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site.config";

/**
 * 広場が無効（`siteConfig.features.plaza` が false）なら 404 にする
 *
 * フラグがオフなら、広場の画面を開けないようにする（実装タスク分割 §0。P12 でオンにした。切り戻すときに効く）。
 * 入口を隠すだけでは URL を直接開けてしまうので、広場のページは最初にこれを呼ぶ
 * （`app/(main)/plaza/plaza-flag.test.ts` で確かめている）。
 */
export function notFoundUnlessPlazaEnabled(): void {
  if (!siteConfig.features.plaza) {
    notFound();
  }
}
