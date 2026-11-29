import { Search } from "lucide-react";
import type { PlazaListPath } from "../../shared/utils/plaza-list-params";

/**
 * 広場の一覧（広場トップ・レポート一覧）の検索欄
 *
 * 検索しても seed を引き継ぐ（並び順を変えない）。ページ番号は送らない（1ページ目に戻す）。
 */
export function PlazaListSearchForm({
  action,
  seed,
  query,
  label,
  placeholder,
}: {
  action: PlazaListPath;
  seed: string;
  query: string;
  /** 検索欄の読み上げ名 */
  label: string;
  placeholder: string;
}) {
  return (
    <form action={action} className="mb-5">
      <div className="flex h-12 items-center gap-2.5 rounded-full border border-mirai-border bg-white pr-4 pl-5">
        <Search
          className="h-[18px] w-[18px] shrink-0 text-mirai-text-muted"
          aria-hidden
        />
        <input
          type="search"
          name="q"
          aria-label={label}
          defaultValue={query}
          placeholder={placeholder}
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>
      <input type="hidden" name="seed" value={seed} />
    </form>
  );
}
