import { describe, expect, it } from "vitest";
import {
  BILL_STATUS_ORDER,
  type BillWithContent,
} from "@/features/bills/shared/types";
import { buildInitialQuestionPrompt } from "./build-initial-question-prompt";
import { subjectHeadingFromBill } from "./subject-from-bill";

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

/** P4 より前の generate-initial-question.ts の組み立て（議案を直接受け取っていた） */
function promptBeforeP4(
  systemPrompt: string,
  bill: BillWithContent | null,
  firstQuestionId: string | undefined
): string {
  const billTitle = bill?.bill_content?.title ?? bill?.name ?? "この議案";
  return `${systemPrompt}\n\n## 重要: これはインタビューの開始です。ユーザーからのメッセージはありません。事前定義質問の最初の質問から始めてください。挨拶は温かく丁寧に（2文程度）、「${billTitle}」についてのインタビューであることを明確に伝えた上で、すぐに最初の質問をしてください。最初の質問にクイックリプライが設定されている場合は、必ず quick_replies フィールドに含めてください。${firstQuestionId ? `最初の質問は ID: ${firstQuestionId} であり、レスポンスの question_id にこの値を含めてください。` : ""}`;
}

describe("buildInitialQuestionPrompt", () => {
  it("見出しと最初の質問の ID を埋め込む", () => {
    expect(
      buildInitialQuestionPrompt({
        systemPrompt: "SYSTEM",
        heading: "テスト法案タイトル",
        firstQuestionId: "q1",
      })
    ).toBe(
      "SYSTEM\n\n## 重要: これはインタビューの開始です。ユーザーからのメッセージはありません。事前定義質問の最初の質問から始めてください。挨拶は温かく丁寧に（2文程度）、「テスト法案タイトル」についてのインタビューであることを明確に伝えた上で、すぐに最初の質問をしてください。最初の質問にクイックリプライが設定されている場合は、必ず quick_replies フィールドに含めてください。最初の質問は ID: q1 であり、レスポンスの question_id にこの値を含めてください。"
    );
  });

  it("対象が引けなければ「この議案」、質問が無ければ ID の文を出さない", () => {
    expect(
      buildInitialQuestionPrompt({
        systemPrompt: "SYSTEM",
        heading: null,
        firstQuestionId: undefined,
      })
    ).toBe(
      "SYSTEM\n\n## 重要: これはインタビューの開始です。ユーザーからのメッセージはありません。事前定義質問の最初の質問から始めてください。挨拶は温かく丁寧に（2文程度）、「この議案」についてのインタビューであることを明確に伝えた上で、すぐに最初の質問をしてください。最初の質問にクイックリプライが設定されている場合は、必ず quick_replies フィールドに含めてください。"
    );
  });

  it.each([
    ["内容あり", makeBill()],
    [
      "内容のタイトルが空",
      makeBill({ bill_content: { ...content, title: "" } }),
    ],
    ["内容なし", makeBill({ bill_content: undefined })],
    ["議案なし", null],
  ] as const)("議案（%s）では P4 より前と同じ文字列になる", (_, bill) => {
    for (const firstQuestionId of ["q1", undefined]) {
      expect(
        buildInitialQuestionPrompt({
          systemPrompt: "SYSTEM",
          heading: bill ? subjectHeadingFromBill(bill) : null,
          firstQuestionId,
        })
      ).toBe(promptBeforeP4("SYSTEM", bill, firstQuestionId));
    }
  });
});

describe("buildInitialQuestionPrompt（議題）", () => {
  it("議題では、作成者が投げかけた問いを見出しにする", () => {
    const result = buildInitialQuestionPrompt({
      systemPrompt: "SYS",
      heading: "子育てで困っていることは何ですか？",
      firstQuestionId: "q1",
      subjectKind: "topic",
    });
    expect(result).toContain(
      "「子育てで困っていることは何ですか？」についてのインタビューであることを明確に伝えた上で"
    );
  });

  it("議題で見出しが引けなかったときは「この議題」と言う", () => {
    const result = buildInitialQuestionPrompt({
      systemPrompt: "SYS",
      heading: null,
      firstQuestionId: undefined,
      subjectKind: "topic",
    });
    expect(result).toContain("「この議題」についてのインタビュー");
    expect(result).not.toContain("この議案");
  });
});
