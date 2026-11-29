import "server-only";

import {
  type InterviewSubject,
  type InterviewSubjectRef,
  subjectFromTopic,
} from "@dejimin-gikai/shared/interview-subject";
import { siteConfig } from "@/config/site.config";
import { getBillByIdAdmin } from "@/features/bills/server/loaders/get-bill-by-id-admin";
import { findPublishedPlazaTopicById } from "@/features/plaza/server/repositories/plaza-topic-repository";
import { plazaTopicInterviewAccess } from "@/features/plaza/shared/utils/plaza-topic-interview-access";
import type { InterviewSubjectWithHeading } from "../../shared/types";
import type { PlazaFlagOptions } from "../../shared/utils/interview-accepts-responses";
import {
  subjectFromBill,
  subjectHeadingFromBill,
} from "../../shared/utils/subject-from-bill";

/**
 * インタビューの対象の中身と見出しを引く（D2 §4-3 の `getInterviewSubject`）
 *
 * - 議案: 管理者用のローダーで引く（非公開の議案も引ける。プレビューでも使うため。P4 より前と同じ）
 * - 議題: 広場の機能フラグがオンで、オープン中で取り下げていない議題だけを引く（キャッシュしない）。見出しは議題の問い（タイトル）。
 *   作成者（名前・会派）はプロンプトに渡さないので、中身に含めない（D3 §2-2）
 */
export async function getInterviewSubjectWithHeading(
  subject: InterviewSubjectRef,
  { plazaEnabled = siteConfig.features.plaza }: PlazaFlagOptions = {}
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
  if (!plazaEnabled) {
    return null;
  }
  const topic = await findPublishedPlazaTopicById(subject.id);
  if (!topic || plazaTopicInterviewAccess(topic) !== "accepting") {
    return null;
  }
  return { subject: subjectFromTopic(topic), heading: topic.title };
}

/** インタビューの対象の中身を引く。プロンプトに渡す */
export async function getInterviewSubject(
  subject: InterviewSubjectRef,
  options?: PlazaFlagOptions
): Promise<InterviewSubject | null> {
  return (
    (await getInterviewSubjectWithHeading(subject, options))?.subject ?? null
  );
}
