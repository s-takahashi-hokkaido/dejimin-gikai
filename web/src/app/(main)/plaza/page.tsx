import type { Metadata } from "next";
import { siteConfig } from "@/config/site.config";
import { PlazaTopPage } from "@/features/plaza/server/components/plaza-top-page";
import {
  PLAZA_PATH,
  type PlazaListSearchParams,
} from "@/features/plaza/shared/utils/plaza-list-params";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza/server/utils/plaza-flag";

export const metadata: Metadata = {
  title: `AIインタビュー広場 | ${siteConfig.siteName}`,
  description: `議員と候補者が出した問いに、AIインタビューで答えられます。`,
  // 並び順の seed ごとに別のページとして扱われないようにする
  alternates: { canonical: PLAZA_PATH },
};

type Props = {
  searchParams: Promise<PlazaListSearchParams>;
};

export default async function PlazaPage({ searchParams }: Props) {
  notFoundUnlessPlazaEnabled();
  return <PlazaTopPage searchParams={await searchParams} />;
}
