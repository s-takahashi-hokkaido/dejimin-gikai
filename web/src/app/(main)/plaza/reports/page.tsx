import type { Metadata } from "next";
import { siteConfig } from "@/config/site.config";
import { PlazaReportsPage } from "@/features/plaza/server/components/plaza-reports-page";
import {
  PLAZA_REPORTS_PATH,
  type PlazaListSearchParams,
} from "@/features/plaza/shared/utils/plaza-list-params";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza/server/utils/plaza-flag";

export const metadata: Metadata = {
  title: `議題のレポート | AIインタビュー広場 | ${siteConfig.siteName}`,
  description:
    "受付が終わった議題について、寄せられた回答をAIが整理したレポートを読めます。",
  // 並び順の seed ごとに別のページとして扱われないようにする
  alternates: { canonical: PLAZA_REPORTS_PATH },
};

type Props = {
  searchParams: Promise<PlazaListSearchParams>;
};

export default async function PlazaReportsRoute({ searchParams }: Props) {
  notFoundUnlessPlazaEnabled();
  return <PlazaReportsPage searchParams={await searchParams} />;
}
