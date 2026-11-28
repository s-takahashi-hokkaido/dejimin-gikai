"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteConfig } from "@/config/site.config";
import { DifficultySelector } from "@/features/bill-difficulty/client/components/difficulty-selector";
import type { DifficultyLevelEnum } from "@/features/bill-difficulty/shared/types";
import { InterviewHeaderActions } from "@/features/interview-session/client/components/interview-header-actions";
import { isInterviewPage, isMainPage } from "@/lib/page-layout-utils";
import { HamburgerMenu } from "./hamburger-menu";
import { SiteSectionSwitch } from "./site-section-switch";

interface HeaderClientProps {
  difficultyLevel: DifficultyLevelEnum;
}

export function HeaderClient({ difficultyLevel }: HeaderClientProps) {
  const pathname = usePathname();
  const showDifficultySelector = isMainPage(pathname);
  const showInterviewActions = isInterviewPage(pathname);

  return (
    <header className="px-3 fixed top-4 left-0 right-0 z-10 max-w-[1440px] mx-auto">
      <div className="rounded-2xl bg-white shadow-sm mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Site Title */}
          <div className="flex items-center">
            <Link
              href="/"
              className="flex items-center space-x-2"
              aria-label="ホーム"
            >
              {/* 狭い幅でサイト名が右のボタン群を押し出さないよう、区切りの位置でだけ折り返す */}
              <div className="text-sm sm:text-base font-bold leading-tight">
                {siteConfig.siteNameParts.map((part) => (
                  <span key={part} className="inline-block whitespace-nowrap">
                    {part}
                  </span>
                ))}
              </div>
            </Link>
          </div>

          {/*
            議会と AIインタビュー広場の切り替え。スマホの幅では右のボタン群と並ばないので、メニューの中に出す。
            インタビュー中は、回答から離れる導線を増やさないよう出さない
          */}
          {!showInterviewActions && (
            <SiteSectionSwitch
              pathname={pathname}
              className="mx-3 hidden sm:inline-flex"
            />
          )}

          {/* Navigation */}
          <nav
            className="flex shrink-0 items-center space-x-2"
            aria-label="補助ナビゲーション"
          >
            {showDifficultySelector && (
              <DifficultySelector currentLevel={difficultyLevel} />
            )}
            {showInterviewActions && <InterviewHeaderActions />}
            <Link
              href="/search"
              aria-label="検索"
              className="p-2 text-mirai-text-muted hover:text-mirai-text transition-colors"
            >
              <Search className="size-5" />
            </Link>
            <HamburgerMenu />
          </nav>
        </div>
      </div>
    </header>
  );
}
