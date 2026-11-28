import { describe, expect, it } from "vitest";
import {
  currentSiteSection,
  showsSiteSectionSwitch,
  siteSectionLinks,
} from "./site-sections";

describe("siteSectionLinks", () => {
  it("広場が有効なら、議会と広場の2つを並べる", () => {
    expect(siteSectionLinks(true)).toEqual([
      { section: "council", label: "議会", href: "/" },
      { section: "plaza", label: "AIインタビュー広場", href: "/plaza" },
    ]);
  });

  it("広場が無効なら、切り替えを出さない", () => {
    expect(siteSectionLinks(false)).toEqual([]);
  });
});

describe("currentSiteSection", () => {
  it.each([
    "/plaza",
    "/plaza/0f9a3c1e-0000-4000-8000-000000000000",
    "/plaza/0f9a3c1e-0000-4000-8000-000000000000/interview/chat",
  ])("%s は広場", (pathname) => {
    expect(currentSiteSection(pathname)).toBe("plaza");
  });

  it.each([
    "/",
    "/bills",
    "/bills/abc/interview",
    "/search",
    "/plazas",
    "/plaza-guide",
  ])("%s は議会", (pathname) => {
    expect(currentSiteSection(pathname)).toBe("council");
  });
});

describe("showsSiteSectionSwitch", () => {
  it.each([
    "/bills/abc/interview/chat",
    "/preview/bills/abc/interview/chat",
    "/plaza/0f9a3c1e-0000-4000-8000-000000000000/interview/chat",
  ])("インタビューのチャット（%s）では出さない", (pathname) => {
    expect(showsSiteSectionSwitch(pathname)).toBe(false);
  });

  it.each([
    "/",
    "/plaza",
    "/bills/abc",
    "/bills/abc/interview",
    "/plaza/0f9a3c1e-0000-4000-8000-000000000000",
  ])("%s では出す", (pathname) => {
    expect(showsSiteSectionSwitch(pathname)).toBe(true);
  });
});
