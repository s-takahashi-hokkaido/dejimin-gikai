/**
 * 来訪者画面の「議会」と「AIインタビュー広場」の切り替え（AIインタビュー広場 機能設計 §4-1）
 *
 * ヘッダーとメニューに置く。広場が無効（`siteConfig.features.plaza` が false）の間は出さない。
 */

/** 来訪者画面の区分。議会（議案・定例会など、広場以外のすべて）と広場 */
export type SiteSection = "council" | "plaza";

export type SiteSectionLink = {
  section: SiteSection;
  label: string;
  href: string;
};

/** 広場のパス。広場の画面はすべてこの下に置く */
const PLAZA_ROOT = "/plaza";

const SITE_SECTION_LINKS: readonly SiteSectionLink[] = [
  { section: "council", label: "議会", href: "/" },
  { section: "plaza", label: "AIインタビュー広場", href: PLAZA_ROOT },
];

/**
 * 切り替えに並べるリンク。広場が無効なら空（入口を出さない）
 */
export function siteSectionLinks(
  plazaEnabled: boolean
): readonly SiteSectionLink[] {
  return plazaEnabled ? SITE_SECTION_LINKS : [];
}

/** 表示中のページがどちらの区分か */
export function currentSiteSection(pathname: string): SiteSection {
  return pathname === PLAZA_ROOT || pathname.startsWith(`${PLAZA_ROOT}/`)
    ? "plaza"
    : "council";
}
