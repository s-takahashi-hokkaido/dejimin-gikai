import { describe, expect, it } from "vitest";
import {
  PLAZA_MAX_PAGE,
  PLAZA_PATH,
  PLAZA_QUERY_MAX_LENGTH,
  PLAZA_REPORTS_PATH,
  PLAZA_TOPICS_PER_PAGE,
  parsePlazaPage,
  parsePlazaQuery,
  plazaListHref,
} from "./plaza-list-params";

describe("parsePlazaQuery", () => {
  it("前後の空白を除く", () => {
    expect(parsePlazaQuery("  除雪  ")).toBe("除雪");
  });

  it("未指定・空白だけなら空文字", () => {
    expect(parsePlazaQuery(undefined)).toBe("");
    expect(parsePlazaQuery("   ")).toBe("");
  });

  it("複数指定されたら先頭を使う", () => {
    expect(parsePlazaQuery(["除雪", "子育て"])).toBe("除雪");
  });

  it("長すぎる語は上限の文字数で切る", () => {
    const query = parsePlazaQuery("あ".repeat(PLAZA_QUERY_MAX_LENGTH + 5));

    expect(Array.from(query)).toHaveLength(PLAZA_QUERY_MAX_LENGTH);
  });

  it("サロゲートペアを途中で切らない", () => {
    const query = parsePlazaQuery("𩸽".repeat(PLAZA_QUERY_MAX_LENGTH + 1));

    expect(query).toBe("𩸽".repeat(PLAZA_QUERY_MAX_LENGTH));
  });

  it("記号はそのまま残す（エスケープは SQL 関数で行う）", () => {
    expect(parsePlazaQuery("100%_達成")).toBe("100%_達成");
  });
});

describe("parsePlazaPage", () => {
  it("正の整数を読む", () => {
    expect(parsePlazaPage("3")).toBe(3);
  });

  it.each([
    ["未指定", undefined],
    ["0", "0"],
    ["負の数", "-1"],
    ["小数", "1.5"],
    ["数字でない", "abc"],
  ])("不正な値（%s）は1ページ目にする", (_label, value) => {
    expect(parsePlazaPage(value)).toBe(1);
  });

  it.each([
    ["SQL の integer を超える位置になる番号", "200000000"],
    ["整数として読めないほど大きな番号", "99999999999999999999"],
  ])("%sは上限に丸める", (_label, value) => {
    expect(parsePlazaPage(value)).toBe(PLAZA_MAX_PAGE);
  });

  it("上限のページでも、位置が SQL の integer に収まる", () => {
    expect((PLAZA_MAX_PAGE - 1) * PLAZA_TOPICS_PER_PAGE).toBeLessThanOrEqual(
      2_147_483_647
    );
  });

  it("複数指定されたら先頭を使う", () => {
    expect(parsePlazaPage(["2", "5"])).toBe(2);
  });
});

describe("plazaListHref", () => {
  const seed = "mhx3k2a0-0123456789abcdef";

  it("seed は必ず載せる", () => {
    expect(plazaListHref({ seed, query: "", page: 1 })).toBe(
      `/plaza?seed=${seed}`
    );
  });

  it("検索語とページ番号を載せる", () => {
    expect(plazaListHref({ seed, query: "除雪", page: 2 })).toBe(
      `/plaza?seed=${seed}&q=%E9%99%A4%E9%9B%AA&page=2`
    );
  });

  it("検索語の記号はエンコードする", () => {
    const href = plazaListHref({ seed, query: "a&page=9", page: 1 });

    expect(new URL(href, "https://example.com").searchParams.get("q")).toBe(
      "a&page=9"
    );
    expect(href).not.toContain("&page=9");
  });

  it("レポート一覧のパスでも作れる", () => {
    expect(
      plazaListHref({ seed, query: "除雪", page: 3 }, PLAZA_REPORTS_PATH)
    ).toBe(`/plaza/reports?seed=${seed}&q=%E9%99%A4%E9%9B%AA&page=3`);
  });
});

describe("PLAZA_REPORTS_PATH", () => {
  it("広場の下に置く（ヘッダーの切り替えで広場として扱われる）", () => {
    expect(PLAZA_REPORTS_PATH).toBe("/plaza/reports");
    expect(PLAZA_REPORTS_PATH.startsWith(`${PLAZA_PATH}/`)).toBe(true);
  });
});
