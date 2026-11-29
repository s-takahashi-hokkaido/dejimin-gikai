import { describe, expect, it } from "vitest";
import type { PlazaTopicDetailRow } from "../types/plaza-topic";
import {
  plazaTopicAcceptsResponses,
  toPlazaTopicDetail,
} from "./build-plaza-topic-detail";

function row(
  overrides: Partial<PlazaTopicDetailRow> = {}
): PlazaTopicDetailRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    title: "冬の除雪について",
    body_md: "## 背景\n\n本文",
    status: "open",
    opened_at: "2026-11-28T03:00:00.000Z",
    closes_at: "2026-12-28T03:00:00.000Z",
    closed_at: null,
    author_display_name: "札幌太郎",
    author_role: "legislator",
    author_faction_name: "市民の会",
    withdrawn_at: null,
    ...overrides,
  };
}

describe("toPlazaTopicDetail", () => {
  it("オープン中の議題を、詳細に出す形にする", () => {
    expect(toPlazaTopicDetail(row())).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      title: "冬の除雪について",
      bodyMd: "## 背景\n\n本文",
      author: {
        displayName: "札幌太郎",
        role: "legislator",
        factionName: "市民の会",
      },
      status: "open",
      openedAt: "2026-11-28T03:00:00.000Z",
      closesAt: "2026-12-28T03:00:00.000Z",
      closedAt: null,
    });
  });

  it("クローズ済みの議題は、クローズした日時を持つ", () => {
    const detail = toPlazaTopicDetail(
      row({ status: "closed", closed_at: "2026-12-20T03:00:00.000Z" })
    );

    expect(detail).toMatchObject({
      status: "closed",
      closedAt: "2026-12-20T03:00:00.000Z",
    });
  });

  it("候補者は、会派の無い作成者になる", () => {
    const detail = toPlazaTopicDetail(
      row({
        author_display_name: "北海花子",
        author_role: "candidate",
        author_faction_name: null,
      })
    );

    expect(detail?.author).toEqual({
      displayName: "北海花子",
      role: "candidate",
      factionName: null,
    });
  });

  it("下書きは見せない", () => {
    expect(
      toPlazaTopicDetail(
        row({ status: "draft", opened_at: null, closes_at: null })
      )
    ).toBeNull();
  });

  it("知らない状態は見せない", () => {
    expect(toPlazaTopicDetail(row({ status: "archived" }))).toBeNull();
  });

  it("取り下げ済みは、オープン中でもクローズ済みでも見せない", () => {
    const withdrawn = { withdrawn_at: "2026-12-01T03:00:00.000Z" };

    expect(toPlazaTopicDetail(row(withdrawn))).toBeNull();
    expect(
      toPlazaTopicDetail(
        row({
          ...withdrawn,
          status: "closed",
          closed_at: "2026-12-20T03:00:00.000Z",
        })
      )
    ).toBeNull();
  });

  it("作成者の名前が無い（空白だけを含む）議題は見せない", () => {
    expect(toPlazaTopicDetail(row({ author_display_name: null }))).toBeNull();
    expect(toPlazaTopicDetail(row({ author_display_name: "  " }))).toBeNull();
  });

  it("オープン日時か締め切りが無い議題は見せない", () => {
    expect(toPlazaTopicDetail(row({ opened_at: null }))).toBeNull();
    expect(toPlazaTopicDetail(row({ closes_at: null }))).toBeNull();
  });
});

describe("plazaTopicAcceptsResponses", () => {
  it("オープン中だけ受け付ける", () => {
    expect(plazaTopicAcceptsResponses({ status: "open" })).toBe(true);
    expect(plazaTopicAcceptsResponses({ status: "closed" })).toBe(false);
  });
});
