import { describe, expect, it } from "vitest";
import {
  BILL_STATUS_ORDER,
  type BillWithContent,
} from "@/features/bills/shared/types";
import { subjectFromBill, subjectHeadingFromBill } from "./subject-from-bill";

const now = new Date().toISOString();

const content: NonNullable<BillWithContent["bill_content"]> = {
  id: "bc-1",
  bill_id: "bill-1",
  title: "テスト法案タイトル",
  summary: "テスト法案の要約です",
  content: "テスト法案の内容",
  difficulty_level: "normal",
  created_at: now,
  updated_at: now,
};

const makeBill = (
  overrides: Partial<BillWithContent> = {}
): BillWithContent => ({
  id: "bill-1",
  bill_number: "",
  bill_type: "bill",
  discussion_overview_points: [],
  name: "テスト議案",
  is_featured: false,
  is_review_completed: true,
  council_session_id: null,
  publish_status: "published",
  published_at: null,
  submitted_date: null,
  submitted_on: null,
  decided_date: null,
  share_thumbnail_url: null,
  status: "submitted",
  status_note: null,
  status_order: BILL_STATUS_ORDER.submitted,
  publish_status_order: 2,
  thumbnail_url: null,
  source_url: null,
  created_at: now,
  updated_at: now,
  bill_content: content,
  tags: [],
  ...overrides,
});

describe("subjectFromBill", () => {
  it("議案名・内容のタイトル・要約・本文を写す", () => {
    expect(subjectFromBill(makeBill())).toEqual({
      ref: { kind: "bill", id: "bill-1" },
      title: "テスト法案タイトル",
      name: "テスト議案",
      summary: "テスト法案の要約です",
      bodyMd: "テスト法案の内容",
    });
  });

  it("内容が無ければ、タイトル・要約・本文は空文字（タイトルを議案名にしない）", () => {
    expect(subjectFromBill(makeBill({ bill_content: undefined }))).toEqual({
      ref: { kind: "bill", id: "bill-1" },
      title: "",
      name: "テスト議案",
      summary: "",
      bodyMd: "",
    });
  });
});

describe("subjectHeadingFromBill", () => {
  it("内容があれば内容のタイトル", () => {
    expect(subjectHeadingFromBill(makeBill())).toBe("テスト法案タイトル");
  });

  it("内容のタイトルが空文字でも、そのまま使う", () => {
    expect(
      subjectHeadingFromBill(
        makeBill({ bill_content: { ...content, title: "" } })
      )
    ).toBe("");
  });

  it("内容が無ければ議案名", () => {
    expect(subjectHeadingFromBill(makeBill({ bill_content: undefined }))).toBe(
      "テスト議案"
    );
  });
});
