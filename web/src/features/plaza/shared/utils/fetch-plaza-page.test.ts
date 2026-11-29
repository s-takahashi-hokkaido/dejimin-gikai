import { describe, expect, it } from "vitest";
import { fetchPlazaPage } from "./fetch-plaza-page";

type Row = { id: number; total_count: number };

/** total 件の行を持つ SQL 関数の代わり。呼ばれた (limit, offset) を記録する */
function fakeRows(total: number) {
  const calls: Array<[number, number]> = [];
  const fetchRows = async (limit: number, offset: number): Promise<Row[]> => {
    calls.push([limit, offset]);
    return Array.from({ length: total }, (_, i) => ({
      id: i + 1,
      total_count: total,
    })).slice(offset, offset + limit);
  };
  return { fetchRows, calls };
}

const toItem = (row: Row) => (row.id === 4 ? null : { id: row.id });

describe("fetchPlazaPage", () => {
  it("指定したページの行を読み、出さない行（null）を除く", async () => {
    const { fetchRows, calls } = fakeRows(7);
    const page = await fetchPlazaPage({
      fetchRows,
      toItem,
      page: 2,
      perPage: 3,
    });

    expect(calls).toEqual([[3, 3]]);
    expect(page).toEqual({
      items: [{ id: 5 }, { id: 6 }],
      total: 7,
      page: 2,
      totalPages: 3,
      from: 4,
      to: 6,
    });
  });

  it("範囲外のページは、最後のページに丸める", async () => {
    const { fetchRows, calls } = fakeRows(7);
    const page = await fetchPlazaPage({
      fetchRows,
      toItem,
      page: 9,
      perPage: 3,
    });

    expect(calls).toEqual([
      [3, 24],
      [1, 0],
      [3, 6],
    ]);
    expect(page).toMatchObject({ items: [{ id: 7 }], page: 3, from: 7, to: 7 });
  });

  it("0件なら、範囲外のページでも空の1ページ目", async () => {
    const { fetchRows } = fakeRows(0);
    expect(
      await fetchPlazaPage({ fetchRows, toItem, page: 5, perPage: 3 })
    ).toEqual({ items: [], total: 0, page: 1, totalPages: 1, from: 0, to: 0 });
  });
});
