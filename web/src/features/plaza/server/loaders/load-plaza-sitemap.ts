import "server-only";
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site.config";
import { buildPlazaSitemap } from "../../shared/utils/build-plaza-sitemap";
import { findPlazaTopicsForSitemap } from "../repositories/plaza-topic-repository";

/**
 * サイトマップに載せる、AIインタビュー広場の項目を読む
 *
 * 広場の機能フラグがオフなら、何も載せない（広場の画面は 404 になるため）。
 *
 * @param options.plazaEnabled 広場の機能フラグ。既定は siteConfig の値（結合テストで切り替える）
 * @param options.now 一覧の更新日時に使う時刻
 */
export async function loadPlazaSitemap(
  baseUrl: string,
  {
    plazaEnabled = siteConfig.features.plaza,
    now = new Date(),
  }: { plazaEnabled?: boolean; now?: Date } = {}
): Promise<MetadataRoute.Sitemap> {
  if (!plazaEnabled) return [];
  return buildPlazaSitemap(baseUrl, await findPlazaTopicsForSitemap(), now);
}
