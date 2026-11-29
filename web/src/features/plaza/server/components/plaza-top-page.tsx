import "server-only";

import { ChevronRight, FileText, MessagesSquare, Search } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@/components/layouts/container";
import { BillsPagination } from "@/features/bills/client/components/bill-list/bills-pagination";
import { PlazaListSearchForm } from "../../client/components/plaza-list-search-form";
import { PlazaTopicCard } from "../../client/components/plaza-topic-card";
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
import { loadPlazaTopicPage } from "../loaders/load-plaza-topic-page";
import { createPlazaSeedNonce } from "../utils/create-plaza-seed-nonce";

/** ページ送りで飛ぶ先。検索欄の下にある一覧の先頭 */
const RESULTS_ANCHOR = "results";

/**
 * 広場トップ（/plaza）。オープン中の議題のランダム一覧と検索（機能設計 §4-4）
 *
 * 並び順は訪問ごとに発行する seed で決める。seed が無い・使えない URL で来たら、
 * 新しい seed を載せた URL に移す。再読み込みや「戻る」でも同じ並び順になり、
 * ページ送りや検索でも同じ議題が2回出ない。
 *
 * 人気順・新着順は使わない（設計思想 2-4）。
 */
export async function PlazaTopPage({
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
  if (issued) {
    // 並び順が変わるので、ページは1ページ目に戻す。検索語は引き継ぐ
    redirect(plazaListHref({ seed: seed.value, query, page: 1 }));
  }

  const topicPage = await loadPlazaTopicPage({
    seed,
    query,
    page: parsePlazaPage(searchParams.page),
  });
  const href = (patch: Partial<PlazaListParams>) =>
    plazaListHref({ seed: seed.value, query, page: 1, ...patch });

  return (
    <Container className="pt-24 pb-8 md:pt-8">
      <h1 className="mb-3 text-3xl font-bold">AIインタビュー広場</h1>
      <div className="mb-5 flex flex-col gap-1 text-sm leading-relaxed text-mirai-text-secondary">
        <p>議員と候補者が出した問いに、AIインタビューで答えられます。</p>
        <p>
          並び順は人気や新しさに関係なく、訪れるたびにランダムに変わります。
        </p>
      </div>

      <Link
        href={PLAZA_REPORTS_PATH}
        className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-black bg-white px-4 py-3 text-sm font-bold hover:bg-muted/50"
      >
        <span className="flex items-center gap-2">
          <FileText className="h-4 w-4 shrink-0" aria-hidden />
          受付が終わった議題のレポートを読む
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
      </Link>

      <PlazaListSearchForm
        action={PLAZA_PATH}
        seed={seed.value}
        query={query}
        label="議題を検索"
        placeholder="タイトル・本文・議員名・会派名で探す"
      />

      <div id={RESULTS_ANCHOR} className="mb-3 scroll-mt-28">
        <p className="text-[13px] font-bold text-mirai-text-secondary">
          {query ? `「${query}」の検索結果 ` : "受付中の議題 "}
          {topicPage.total}件
          {topicPage.totalPages > 1 && (
            <span className="ml-1 font-medium text-mirai-text-muted">
              {`（${topicPage.from}〜${topicPage.to}件目）`}
            </span>
          )}
        </p>
      </div>

      {topicPage.items.length === 0 ? (
        <EmptyState query={query} clearHref={href({ query: "" })} />
      ) : (
        <ul className="flex flex-col gap-3">
          {topicPage.items.map((topic) => (
            <li key={topic.id}>
              <PlazaTopicCard topic={topic} />
            </li>
          ))}
        </ul>
      )}

      <BillsPagination
        page={topicPage.page}
        totalPages={topicPage.totalPages}
        hrefForPage={(page) => `${href({ page })}#${RESULTS_ANCHOR}`}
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
        <MessagesSquare
          className="h-10 w-10 text-mirai-text-placeholder"
          aria-hidden
        />
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-base font-bold">
          {query
            ? "該当する議題が見つかりませんでした"
            : "いま受付中の議題はありません"}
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
          受付中の議題をすべて見る
        </Link>
      )}
    </div>
  );
}
