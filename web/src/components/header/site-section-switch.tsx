import Link from "next/link";
import { siteConfig } from "@/config/site.config";
import {
  currentSiteSection,
  showsSiteSectionSwitch,
  siteSectionLinks,
} from "@/lib/site-sections";
import { cn } from "@/lib/utils";

/**
 * 「議会」と「AIインタビュー広場」の切り替え（AIインタビュー広場 機能設計 §4-1）
 *
 * 表示中の区分を強調する。広場が無効な間は何も出さない（入口を出さない）。
 * インタビューのチャットの画面でも出さない（showsSiteSectionSwitch）。
 */
export function SiteSectionSwitch({
  pathname,
  className,
}: {
  pathname: string;
  className?: string;
}) {
  const links = siteSectionLinks(siteConfig.features.plaza);
  if (links.length === 0 || !showsSiteSectionSwitch(pathname)) return null;

  const current = currentSiteSection(pathname);

  return (
    <nav
      aria-label="議会とAIインタビュー広場の切り替え"
      className={cn(
        "inline-flex items-center rounded-full border border-mirai-border bg-mirai-surface p-0.5",
        className
      )}
    >
      {links.map(({ section, label, href }) => {
        const active = section === current;
        return (
          <Link
            key={section}
            href={href}
            aria-current={active ? "true" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors",
              active
                ? "bg-mirai-gradient text-mirai-text"
                : "text-mirai-text-secondary hover:text-mirai-text"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
