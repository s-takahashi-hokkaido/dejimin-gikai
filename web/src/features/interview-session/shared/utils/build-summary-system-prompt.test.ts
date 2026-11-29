import { subjectFromTopic } from "@dejimin-gikai/shared/interview-subject";
import { describe, expect, it } from "vitest";
import {
  BILL_STATUS_ORDER,
  type BillWithContent,
} from "@/features/bills/shared/types";
import { subjectFromBill } from "./subject-from-bill";
import { buildSummarySystemPrompt } from "./build-summary-system-prompt";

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
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  bill_content: {
    id: "bc-1",
    bill_id: "bill-1",
    title: "テスト法案タイトル",
    summary: "テスト法案の要約です",
    content: "テスト法案の内容",
    difficulty_level: "normal",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  tags: [],
  ...overrides,
});

describe("buildSummarySystemPrompt", () => {
  it("正常なbill情報・テーマ・メッセージでプロンプトに全情報が含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: ["医療", "教育"] },
      messages: [
        { role: "assistant", content: "こんにちは" },
        { role: "user", content: "賛成です" },
      ],
    });

    expect(result).toContain("テスト法案");
    expect(result).toContain("テスト法案タイトル");
    expect(result).toContain("テスト法案の要約です");
    expect(result).toContain("- 医療");
    expect(result).toContain("- 教育");
    expect(result).toContain("assistant: こんにちは");
    expect(result).toContain("user: 賛成です");
  });

  it("bill=nullの場合のフォールバック（空文字）", () => {
    const result = buildSummarySystemPrompt({
      subject: null,
      interviewConfig: { themes: ["テーマ1"] },
      messages: [{ role: "user", content: "テスト" }],
    });

    expect(result).toContain("- 法案名: \n");
    expect(result).toContain("- 法案タイトル: \n");
    expect(result).toContain("- 法案要約: \n");
  });

  it("テーマ未設定の場合「（テーマ未設定）」が含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: null,
      messages: [{ role: "user", content: "テスト" }],
    });

    expect(result).toContain("（テーマ未設定）");
  });

  it("テーマが複数ある場合、全テーマが「- テーマ名」形式で含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: ["経済", "環境", "安全保障"] },
      messages: [],
    });

    expect(result).toContain("- 経済");
    expect(result).toContain("- 環境");
    expect(result).toContain("- 安全保障");
  });

  it("メッセージ空配列の場合エラーなく動く", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: ["テーマ1"] },
      messages: [],
    });

    expect(result).toContain("## 会話履歴\n\n");
  });

  it("会話履歴が 'role: content' フォーマットで含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: [] },
      messages: [
        { role: "assistant", content: "質問1" },
        { role: "user", content: "回答1" },
        { role: "assistant", content: "質問2" },
        { role: "user", content: "回答2" },
      ],
    });

    expect(result).toContain(
      "assistant: 質問1\nuser: 回答1\nassistant: 質問2\nuser: 回答2"
    );
  });

  it("IDつきのuserメッセージが msg_id 付きフォーマットで含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: [] },
      messages: [
        { role: "assistant", content: "質問1" },
        { role: "user", content: "回答1", id: "msg-uuid-1" },
        { role: "assistant", content: "質問2" },
        { role: "user", content: "回答2", id: "msg-uuid-2" },
      ],
    });

    expect(result).toContain("user [msg_id:msg-uuid-1]: 回答1");
    expect(result).toContain("user [msg_id:msg-uuid-2]: 回答2");
    expect(result).toContain("assistant: 質問1");
    expect(result).toContain("assistant: 質問2");
  });

  it("source_message_idの指示がプロンプトに含まれる", () => {
    const result = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: { themes: [] },
      messages: [],
    });

    expect(result).toContain("source_message_id");
  });
});

describe("buildSummarySystemPrompt（議題。D3 §5）", () => {
  const topic = subjectFromTopic({
    id: "11111111-1111-1111-1111-111111111111",
    title: "子育てで困っていることは何ですか？",
    body_md: "本文はレポートの材料にしない",
  });
  const result = buildSummarySystemPrompt({
    subject: topic,
    interviewConfig: { themes: ["保育"] },
    messages: [{ role: "user", content: "送迎が大変です", id: "m1" }],
  });

  it("議題の問いだけを渡し、本文は渡さない", () => {
    expect(result).toContain(
      "## 議題\n- 議員・候補者が投げかけた問い: 子育てで困っていることは何ですか？"
    );
    expect(result).not.toContain("本文はレポートの材料にしない");
    expect(result).not.toContain("法案");
  });

  it("賛否（stance）の節を出さず、以降の番号を詰める", () => {
    expect(result).not.toContain("stance");
    expect(result).not.toContain("for: 賛成");
    expect(result).toContain("### 1. summary（主張の要約）");
    expect(result).toContain("### 2. role（立場・属性）");
    expect(result).toContain("### 3. role_description（立場の詳細説明）");
    expect(result).toContain("### 4. role_title（立場の短縮タイトル）");
    expect(result).toContain("### 5. opinions（具体的な主張）");
    expect(result).toContain("### 6. scores（スコアリング）");
    expect(result).not.toContain("### 7.");
  });

  it("各主張に、そう考えるに至った経験や理由を含めさせる", () => {
    expect(result).toContain(
      "- **重要**: 元の対話ログに書かれていないことは記載しない\n- 各主張の content には、そう考えるに至った経験や理由を、対話ログに書かれている範囲で含める"
    );
  });

  it("スコアの観点を議題向けに置き換える", () => {
    expect(result).toContain(
      "このインタビューを「議題についての検討の参考資料」として評価し"
    );
    expect(result).toContain(
      "- **impact**: 影響度（0-100）- 議題に関わる暮らしや地域・社会への影響について言及があるか"
    );
  });

  it("個人を特定できる情報を書かないよう、注意事項の最後に足す", () => {
    expect(
      result.endsWith(
        "- 対話ログにないことは絶対に記載しないでください\n- 回答者の氏名・住所・勤務先名・連絡先など、個人を特定できる情報はレポートに書かないでください"
      )
    ).toBe(true);
  });

  it("議案では stance の節が2番目に残る（番号は変わらない）", () => {
    const billResult = buildSummarySystemPrompt({
      subject: subjectFromBill(makeBill()),
      interviewConfig: null,
      messages: [],
    });
    expect(billResult).toContain(
      "### 2. stance（賛否）\n- for: 賛成\n- against: 反対\n- neutral: 期待と懸念の両方がある\n\n### 3. role（立場・属性）"
    );
    expect(billResult).toContain("### 7. scores（スコアリング）");
  });
});
