import { describe, expect, it } from "vitest";

import {
  extractBillIdFromPath,
  extractInterviewSubjectFromPath,
  isInterviewPage,
  isInterviewSection,
  isMainPage,
} from "./page-layout-utils";

describe("isMainPage", () => {
  it("returns true for the top page", () => {
    expect(isMainPage("/")).toBe(true);
  });

  it("returns true for a bill detail page", () => {
    expect(isMainPage("/bills/abc-123")).toBe(true);
  });

  it("returns false for a bill sub-page", () => {
    expect(isMainPage("/bills/abc-123/interview")).toBe(false);
  });

  it("returns false for an unrelated path", () => {
    expect(isMainPage("/about")).toBe(false);
  });

  // 一覧でも難易度の切り替えとチャットのサイドバーを出す。
  it("returns true for the bills list page", () => {
    expect(isMainPage("/bills")).toBe(true);
  });

  // 末尾スラッシュは Next 側で正規化されるため、素の一致だけを見る。
  it("returns false for the bills list page with a trailing slash", () => {
    expect(isMainPage("/bills/")).toBe(false);
  });
});

describe("isInterviewPage", () => {
  it("returns true for an interview chat page", () => {
    expect(isInterviewPage("/bills/abc-123/interview/chat")).toBe(true);
  });

  it("returns false for an interview page without /chat", () => {
    expect(isInterviewPage("/bills/abc-123/interview")).toBe(false);
  });

  it("returns false for a bill detail page", () => {
    expect(isInterviewPage("/bills/abc-123")).toBe(false);
  });

  it("returns false for the top page", () => {
    expect(isInterviewPage("/")).toBe(false);
  });
});

describe("isInterviewSection", () => {
  it("returns true for the interview LP page", () => {
    expect(isInterviewSection("/bills/abc-123/interview")).toBe(true);
  });

  it("returns true for the interview chat page", () => {
    expect(isInterviewSection("/bills/abc-123/interview/chat")).toBe(true);
  });

  it("returns false for a bill detail page", () => {
    expect(isInterviewSection("/bills/abc-123")).toBe(false);
  });

  it("returns false for the top page", () => {
    expect(isInterviewSection("/")).toBe(false);
  });

  it("returns false for unrelated paths", () => {
    expect(isInterviewSection("/about")).toBe(false);
  });
});

describe("extractBillIdFromPath", () => {
  it("extracts bill ID from a bill detail path", () => {
    expect(extractBillIdFromPath("/bills/abc-123")).toBe("abc-123");
  });

  it("extracts bill ID from a bill sub-path", () => {
    expect(extractBillIdFromPath("/bills/abc-123/interview/chat")).toBe(
      "abc-123"
    );
  });

  it("returns null when path does not contain /bills/", () => {
    expect(extractBillIdFromPath("/about")).toBeNull();
  });

  it("returns null for the top page", () => {
    expect(extractBillIdFromPath("/")).toBeNull();
  });
});

describe("AIインタビュー広場の議題のインタビュー", () => {
  it("議題のチャットの画面はインタビューのページ", () => {
    expect(isInterviewPage("/plaza/topic-1/interview/chat")).toBe(true);
  });

  it("議題の説明ページ（LP）はインタビューのページではない", () => {
    expect(isInterviewPage("/plaza/topic-1/interview")).toBe(false);
  });

  it("議題の説明ページとチャットの画面はインタビューセクション", () => {
    expect(isInterviewSection("/plaza/topic-1/interview")).toBe(true);
    expect(isInterviewSection("/plaza/topic-1/interview/chat")).toBe(true);
  });

  it("広場トップと議題詳細はインタビューセクションではない", () => {
    expect(isInterviewSection("/plaza")).toBe(false);
    expect(isInterviewSection("/plaza/topic-1")).toBe(false);
  });
});

describe("extractInterviewSubjectFromPath", () => {
  it("議案のインタビューの URL から議案を読む", () => {
    expect(
      extractInterviewSubjectFromPath("/bills/abc-123/interview/chat")
    ).toEqual({ kind: "bill", id: "abc-123" });
  });

  it("議案のプレビューの URL からも議案を読む", () => {
    expect(
      extractInterviewSubjectFromPath("/preview/bills/abc-123/interview/chat")
    ).toEqual({ kind: "bill", id: "abc-123" });
  });

  it("議題のインタビューの URL から議題を読む", () => {
    expect(
      extractInterviewSubjectFromPath("/plaza/topic-1/interview/chat")
    ).toEqual({ kind: "topic", id: "topic-1" });
    expect(extractInterviewSubjectFromPath("/plaza/topic-1/interview")).toEqual(
      { kind: "topic", id: "topic-1" }
    );
  });

  it("インタビューのページでなければ null", () => {
    expect(extractInterviewSubjectFromPath("/plaza")).toBeNull();
    expect(extractInterviewSubjectFromPath("/plaza/topic-1")).toBeNull();
    expect(extractInterviewSubjectFromPath("/")).toBeNull();
  });
});
