import "server-only";

import { ArrowLeft, FileText, Search } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@/components/layouts/container";
import { BillsPagination } from "@/features/bills/client/components/bill-list/bills-pagination";
import { TOPIC_REPORT_SUFFICIENT_RESPONSES } from "@dejimin-gikai/shared/topic-report";
import { PlazaListSearchForm } from "../../client/components/plaza-list-search-form";
import { PlazaReportCard } from "../../client/components/plaza-report-card";
import {
  PLAZA_PATH,
  PLAZA_REPORTS_PATH,
  type PlazaListParams,
  type PlazaListSearchParams,
  parsePlazaPage,
  parsePlazaQuery,
  plazaListHref,
} from "../../shared/utils/plaza-list-params";
import { resolvePlazaSeed } from "../../shared/utils/plaza-seed";
import { loadPlazaReportPage } from "../loaders/load-plaza-report-page";
import { createPlazaSeedNonce } from "../utils/create-plaza-seed-nonce";

/** ページ送りで飛ぶ先。検索欄の下にある一覧の先頭 */
const RESULTS_ANCHOR = "results";

/**
 * レポート一覧（/plaza/reports）。受付が終わった議題のランダム一覧と検索（機能設計 §4-2・§4-3。P10）
 *
 * 並び順は広場トップと同じく、訪問ごとに発行する seed で決める（K5）。人気順・新着順・回答数順は使わない（設計思想 2-4）。
 * seed が無い・使えない URL で来たら、新しい seed を載せた URL に移す。
 * カードには回答数と、0件なら「回答なし」、1〜9件なら「回答数不足」のバッジを出す（設計思想 2-9）。
 */
export async function PlazaReportsPage({
  searchParams,
}: {
  searchParams: PlazaListSearchParams;
}) {
  const query = parsePlazaQuery(searchParams.q);
  const { seed, issued } = resolvePlazaSeed(
    searchParams.seed,
    new Date(),
    createPlazaSeedNonce
  );
  const href = (params: PlazaListParams) =>
    plazaListHref(params, PLAZA_REPORTS_PATH);
  if (issued) {
    // 並び順が変わるので、ページは1ページ目に戻す。検索語は引き継ぐ
    redirect(href({ seed: seed.value, query, page: 1 }));
  }

  const reportPage = await loadPlazaReportPage({
    seed,
    query,
    page: parsePlazaPage(searchParams.page),
  });
  const pageHref = (patch: Partial<PlazaListParams>) =>
    href({ seed: seed.value, query, page: 1, ...patch });

  return (
    <Container className="pt-24 pb-8 md:pt-8">
      <Link
        href={PLAZA_PATH}
        className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-mirai-text-secondary hover:opacity-80"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        AIインタビュー広場
      </Link>

      <h1 className="mb-3 text-3xl font-bold">議題のレポート</h1>
      <div className="mb-5 flex flex-col gap-1 text-sm leading-relaxed text-mirai-text-secondary">
        <p>
          受付が終わった議題について、寄せられた回答をAIが整理したレポートを読めます。
        </p>
        <p>
          並び順は人気や新しさに関係なく、訪れるたびにランダムに変わります。回答が
          {TOPIC_REPORT_SUFFICIENT_RESPONSES}
          件に満たないレポートには「回答数不足」と表示しています。
        </p>
      </div>

      <PlazaListSearchForm
        action={PLAZA_REPORTS_PATH}
        seed={seed.value}
        query={query}
        label="レポートを検索"
        placeholder="タイトル・本文・議員名・会派名で探す"
      />

      <div id={RESULTS_ANCHOR} className="mb-3 scroll-mt-28">
        <p className="text-[13px] font-bold text-mirai-text-secondary">
          {query ? `「${query}」の検索結果 ` : "受付が終わった議題 "}
          {reportPage.total}件
          {reportPage.totalPages > 1 && (
            <span className="ml-1 font-medium text-mirai-text-muted">
              {`（${reportPage.from}〜${reportPage.to}件目）`}
            </span>
          )}
        </p>
      </div>

      {reportPage.items.length === 0 ? (
        <EmptyState query={query} clearHref={pageHref({ query: "" })} />
      ) : (
        <ul className="flex flex-col gap-3">
          {reportPage.items.map((report) => (
            <li key={report.id}>
              <PlazaReportCard report={report} />
            </li>
          ))}
        </ul>
      )}

      <BillsPagination
        page={reportPage.page}
        totalPages={reportPage.totalPages}
        hrefForPage={(page) => `${pageHref({ page })}#${RESULTS_ANCHOR}`}
      />
    </Container>
  );
}

function EmptyState({
  query,
  clearHref,
}: {
  query: string;
  clearHref: string;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-mirai-border bg-white px-6 py-16 text-center">
      {query ? (
        <Search className="h-10 w-10 text-mirai-text-placeholder" aria-hidden />
      ) : (
        <FileText
          className="h-10 w-10 text-mirai-text-placeholder"
          aria-hidden
        />
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-base font-bold">
          {query
            ? "該当するレポートが見つかりませんでした"
            : "受付が終わった議題はまだありません"}
        </p>
        {query && (
          <p className="text-[13px] text-mirai-text-muted">
            キーワードを変えてお試しください
          </p>
        )}
      </div>
      {query && (
        <Link
          href={clearHref}
          className="text-sm font-bold underline hover:opacity-80"
        >
          レポートをすべて見る
        </Link>
      )}
    </div>
  );
}
