import "server-only";
import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site.config";
import { buildPlazaSitemap } from "../../shared/utils/build-plaza-sitemap";
import { findPlazaTopicsForSitemap } from "../repositories/plaza-topic-repository";

/**
 * サイトマップに載せる、AIインタビュー広場の項目を読む
 *
 * 広場の機能フラグがオフなら、何も載せない（広場の画面は 404 になるため）。
 * 読み込みに失敗しても、ログに残して空にする（議案を含むサイトマップ全体を 500 にしないため）。
 *
 * @param options.plazaEnabled 広場の機能フラグ。既定は siteConfig の値（結合テストで切り替える）
 */
export async function loadPlazaSitemap(
  baseUrl: string,
  { plazaEnabled = siteConfig.features.plaza }: { plazaEnabled?: boolean } = {}
): Promise<MetadataRoute.Sitemap> {
  if (!plazaEnabled) return [];
  try {
    return buildPlazaSitemap(baseUrl, await findPlazaTopicsForSitemap());
  } catch (error) {
    console.error("[sitemap] Failed to load plaza topics:", error);
    return [];
  }
}
