import { describe, expect, it } from "vitest";
import type { PlazaTopicListRow } from "../types/plaza-topic";
import {
  buildPlazaTopicPage,
  plazaPageOffset,
  plazaTotalPages,
  toPlazaTopicListItem,
} from "./build-plaza-topic-page";

function row(overrides: Partial<PlazaTopicListRow> = {}): PlazaTopicListRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "冬の除雪について",
    author_display_name: "札幌太郎",
    author_role: "legislator",
    author_faction_name: "市民の会",
    closes_at: "2026-12-28T03:00:00.000Z",
    total_count: 1,
    ...overrides,
  };
}

describe("plazaPageOffset", () => {
  it("ページ番号から位置を求める", () => {
    expect(plazaPageOffset(1, 20)).toBe(0);
    expect(plazaPageOffset(3, 20)).toBe(40);
  });

  it("1より小さいページは1ページ目として扱う", () => {
    expect(plazaPageOffset(0, 20)).toBe(0);
  });

  it("1ページあたりの数が正の整数でなければ例外", () => {
    expect(() => plazaPageOffset(1, 0)).toThrow(RangeError);
  });
});

describe("plazaTotalPages", () => {
  it("総数から総ページ数を求める", () => {
    expect(plazaTotalPages(41, 20)).toBe(3);
    expect(plazaTotalPages(40, 20)).toBe(2);
  });

  it("0件でも1ページ", () => {
    expect(plazaTotalPages(0, 20)).toBe(1);
  });
});

describe("toPlazaTopicListItem", () => {
  it("作成者の写しをまとめる", () => {
    expect(toPlazaTopicListItem(row())).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      title: "冬の除雪について",
      author: {
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      },
      closesAt: "2026-12-28T03:00:00.000Z",
    });
  });

  it("候補者の会派は null", () => {
    expect(
      toPlazaTopicListItem(
        row({ author_role: "candidate", author_faction_name: null })
      )?.author
    ).toEqual({
      displayName: "札幌太郎",
      role: "candidate",
      factionName: null,
    });
  });

  it("作成者の名前が無い行は出さない", () => {
    expect(toPlazaTopicListItem(row({ author_display_name: null }))).toBeNull();
    expect(toPlazaTopicListItem(row({ author_display_name: "  " }))).toBeNull();
  });
});

describe("buildPlazaTopicPage", () => {
  it("行の total_count から総数と総ページ数を読む", () => {
    const rows = [
      row({ id: "a", total_count: 45 }),
      row({ id: "b", total_count: 45 }),
    ];

    const page = buildPlazaTopicPage(rows, 3, 20);

    expect(page.items.map((item) => item.id)).toEqual(["a", "b"]);
    expect(page).toMatchObject({
      total: 45,
      page: 3,
      totalPages: 3,
      from: 41,
      to: 42,
    });
  });

  it("行が無ければ0件", () => {
    expect(buildPlazaTopicPage([], 1, 20)).toEqual({
      items: [],
      total: 0,
      page: 1,
      totalPages: 1,
      from: 0,
      to: 0,
    });
  });

  it("作成者の無い行はカードにしない", () => {
    const rows = [
      row({ id: "a", total_count: 2 }),
      row({ id: "b", total_count: 2, author_display_name: null }),
    ];

    expect(
      buildPlazaTopicPage(rows, 1, 20).items.map((item) => item.id)
    ).toEqual(["a"]);
  });
});
