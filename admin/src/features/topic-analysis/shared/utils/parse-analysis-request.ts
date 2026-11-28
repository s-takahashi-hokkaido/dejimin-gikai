import {
  type InterviewSubjectRef,
  parseSubjectRef,
} from "@dejimin-gikai/shared/interview-subject";

/**
 * 論点分析の API ルート（/api/topic-analysis/run・phases/*）の body を読む
 *
 * body は `subject: { kind, id }` で対象を受け取る（D2 §6-5）。
 * 置き換える前の `billId` も議案として読む。デプロイの途中で、古い版のフェーズが新しい版の次のフェーズを
 * `billId` つきで呼ぶことがあるため（実行中のバージョンを壊さない）。
 */

/** body から分析の対象を読む。形が違えば null */
export function parseAnalysisSubject(
  body: unknown
): InterviewSubjectRef | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { subject, billId } = body as { subject?: unknown; billId?: unknown };

  if (subject !== undefined) {
    return parseSubjectRef(subject);
  }
  if (billId !== undefined) {
    return parseSubjectRef({ kind: "bill", id: billId });
  }
  return null;
}

/** フェーズの API ルートの body（`{ versionId, subject }`）を読む。形が違えば null */
export function parseAnalysisPhaseRequest(
  body: unknown
): { versionId: string; subject: InterviewSubjectRef } | null {
  const versionId = readVersionId(body);
  const subject = parseAnalysisSubject(body);
  if (versionId === null || subject === null) {
    return null;
  }
  return { versionId, subject };
}

/** body の versionId。無ければ null（失敗の記録に使うので、対象とは別に読めるようにする） */
export function readVersionId(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const { versionId } = body as { versionId?: unknown };
  return typeof versionId === "string" && versionId !== "" ? versionId : null;
}
