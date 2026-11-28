import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";
import type { BillWithContent } from "@/features/bills/shared/types";

/**
 * 議案から、プロンプトに渡す対象の中身を作る（D2 §4-2）
 *
 * 値の取り方は、P4 より前のプロンプト（`loop-mode.ts`・`bulk-mode.ts`・`build-summary-system-prompt.ts`）が
 * 議案から取り出していたのと同じにする。議案のプロンプトを1文字も変えないため（D2 §4-3）。
 * - title は内容のタイトルで、内容が無ければ空文字（議案名に切り替えない。「法案タイトル」の行が変わるため）
 * - 内容（bill_content）は、閲覧者の難易度のもの
 */
export function subjectFromBill(bill: BillWithContent): InterviewSubject {
  return {
    ref: { kind: "bill", id: bill.id },
    title: bill.bill_content?.title || "",
    name: bill.name || "",
    summary: bill.bill_content?.summary || "",
    bodyMd: bill.bill_content?.content || "",
  };
}

/**
 * 議案の見出し。最初の挨拶で「〜についてのインタビュー」と示す名前
 *
 * 内容があれば内容のタイトル（空文字でもそのまま）、無ければ議案名。
 * P4 より前の `generate-initial-question.ts` と同じ取り方。
 */
export function subjectHeadingFromBill(bill: BillWithContent): string {
  return bill.bill_content?.title ?? bill.name;
}
