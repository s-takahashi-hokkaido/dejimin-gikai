import "server-only";

import type {
  InterviewSubject,
  InterviewSubjectRef,
} from "@dejimin-gikai/shared/interview-subject";
import { getBillByIdAdmin } from "@/features/bills/server/loaders/get-bill-by-id-admin";
import type { InterviewSubjectWithHeading } from "../../shared/types";
import {
  subjectFromBill,
  subjectHeadingFromBill,
} from "../../shared/utils/subject-from-bill";

/**
 * インタビューの対象の中身と見出しを引く（D2 §4-3 の `getInterviewSubject`）
 *
 * - 議案: 管理者用のローダーで引く（非公開の議案も引ける。プレビューでも使うため。P4 より前と同じ）
 * - 議題: まだ引かない（null）。P7 で入れる
 */
export async function getInterviewSubjectWithHeading(
  subject: InterviewSubjectRef
): Promise<InterviewSubjectWithHeading | null> {
  if (subject.kind === "bill") {
    const bill = await getBillByIdAdmin(subject.id);
    if (!bill) {
      return null;
    }
    return {
      subject: subjectFromBill(bill),
      heading: subjectHeadingFromBill(bill),
    };
  }
  return null;
}

/** インタビューの対象の中身を引く。プロンプトに渡す */
export async function getInterviewSubject(
  subject: InterviewSubjectRef
): Promise<InterviewSubject | null> {
  return (await getInterviewSubjectWithHeading(subject))?.subject ?? null;
}
