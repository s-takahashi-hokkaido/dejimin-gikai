import { PLAZA_PATH } from "@/features/plaza/shared/utils/plaza-list-params";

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

const SITE_SECTION_LINKS: readonly SiteSectionLink[] = [
  { section: "council", label: "議会", href: "/" },
  { section: "plaza", label: "AIインタビュー広場", href: PLAZA_PATH },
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
  return pathname === PLAZA_PATH || pathname.startsWith(`${PLAZA_PATH}/`)
    ? "plaza"
    : "council";
}

/** インタビューのチャットの画面（議案・議題。議案のプレビューを含む） */
const INTERVIEW_CHAT_PATTERN = /\/(bills|plaza)\/[^/]+\/interview\/chat$/;

/**
 * 切り替えを出してよいページか
 *
 * インタビューのチャットの画面では、ヘッダーにもメニューにも出さない。回答から離れる導線を増やさないため。
 */
export function showsSiteSectionSwitch(pathname: string): boolean {
  return !INTERVIEW_CHAT_PATTERN.test(pathname);
}
