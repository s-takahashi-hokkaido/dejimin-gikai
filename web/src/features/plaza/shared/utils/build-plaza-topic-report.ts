import { isUuid } from "@dejimin-gikai/shared/interview-subject";
import {
  isTopicResponsesInsufficient,
  resolveTopicReportState,
  splitTopicSummaryMarkdown,
  type TopicReportState,
} from "@dejimin-gikai/shared/topic-report";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import type {
  PlazaReportOpinion,
  PlazaReportSummary,
  PlazaReportTopic,
  PlazaTopicReport,
  PlazaTopicReportStatus,
  PlazaTopicResponsesBadge,
} from "../types/plaza-topic-report";

/**
 * 議題のレポート（論点分析の結果）を、来訪者に見せる形にする（機能設計 §4-7・§6-3。P10）
 *
 * - 見せるのは、完了した最新の版だけ。失敗・作成中の版の中身は出さない
 *   （議題の分析は、完了した版が1つまでで、完了したら次の版を作れない。P9 の DB の制約）
 * - 回答数不足（1〜9件）でも隠さずに出し、不足していることを明示する（設計思想 2-9）
 */

/** 議題詳細の、レポートの位置のアンカー（id） */
export const PLAZA_TOPIC_REPORT_ANCHOR = "report";

/** 議題詳細のレポートの位置へのリンク（レポート一覧のカードのリンク先） */
export function plazaTopicReportHref(topicId: string): string {
  return `${getSubjectDetailLink({ kind: "topic", id: topicId })}#${PLAZA_TOPIC_REPORT_ANCHOR}`;
}

/** レポートの状態（resolveTopicReportState の結果）を、来訪者に見せる状態にする。クローズ前は null（出さない） */
export function plazaTopicReportStatus(
  state: TopicReportState
): PlazaTopicReportStatus | null {
  return state.kind === "not_closed" ? null : state.kind;
}

/**
 * 回答数のバッジ。0件は「回答なし」、1〜9件は「回答数不足」、10件以上は出さない
 */
export function plazaTopicResponsesBadge(
  status: PlazaTopicReportStatus,
  responsesCount: number
): PlazaTopicResponsesBadge | null {
  if (status === "no_responses" || responsesCount <= 0) {
    return "no_responses";
  }
  return isTopicResponsesInsufficient(responsesCount) ? "insufficient" : null;
}

/** 回答数不足の帯の文面（機能設計 §4-7） */
export function plazaTopicInsufficientNotice(responsesCount: number): string {
  return `回答が${responsesCount}件のため、傾向として読むには不十分です。`;
}

/**
 * 中間結果の sessions_count（レポートが材料にした、クローズ時点で完了した回答の数。P8）を読む。読めなければ null
 */
export function readReportSessionsCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

/**
 * 論点の説明（description_md）の引用リンク。admin の回答の詳細を指している（P8 の validateAndReplaceReferences）
 *
 * 例: `[インタビュー#3](/plaza-topics/<議題 ID>/responses/<セッション ID>)`
 */
const ADMIN_RESPONSE_LINK_PATTERN =
  /\[([^\]\n]*)\]\(\/plaza-topics\/[^/\s)]+\/responses\/([^/\s)?#]+)\)/g;

/** 論点の説明の引用リンクが指すセッションの ID（重複なし、現れた順） */
export function extractReportReferenceSessionIds(markdown: string): string[] {
  const ids = [...markdown.matchAll(ADMIN_RESPONSE_LINK_PATTERN)].map(
    (match) => match[2]
  );
  return [...new Set(ids)];
}

/** 個別レポートの公開ページのパス */
export function publicReportPath(reportId: string): string {
  return `/report/${reportId}`;
}

/**
 * 論点の説明の引用リンクを、来訪者向けに張り替える
 *
 * admin の回答の詳細へのリンクは、来訪者には開けないうえに、管理画面のパスと回答の ID を見せることになる。
 * 個別レポートを公開している回答（クローズ後に、本人と運営者が公開したもの。K6）なら、その公開ページへ張り替える。
 * 公開していなければリンクを外し、「インタビュー#N」の文字だけを残す（どの意見の引用かは、番号で読める）。
 *
 * @param publicReportIds セッションの ID → 公開している個別レポートの ID
 */
export function rewriteReportReferences(
  markdown: string,
  publicReportIds: ReadonlyMap<string, string>
): string {
  return markdown.replace(
    ADMIN_RESPONSE_LINK_PATTERN,
    (_, label: string, sessionId: string) => {
      const reportId = publicReportIds.get(sessionId);
      return reportId ? `[${label}](${publicReportPath(reportId)})` : label;
    }
  );
}

/** topic_analysis_topics.representative_opinions の1件（JSONB。admin の RepresentativeOpinion） */
type RawRepresentativeOpinion = {
  session_id?: unknown;
  opinion_title?: unknown;
  opinion_content?: unknown;
  ref_id?: unknown;
};

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** 代表的な意見の JSONB から、読める行だけを取り出す */
function parseRepresentativeOpinions(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: RawRepresentativeOpinion | null) => {
    if (typeof item !== "object" || item === null) return [];
    const title = nonEmptyString(item.opinion_title);
    const content = nonEmptyString(item.opinion_content);
    if (!title || !content) return [];
    return [
      {
        sessionId: typeof item.session_id === "string" ? item.session_id : null,
        title,
        content,
        refId:
          typeof item.ref_id === "number" && Number.isInteger(item.ref_id)
            ? item.ref_id
            : null,
      },
    ];
  });
}

/**
 * 代表的な意見を、来訪者に見せる形にする
 *
 * 出すのは AI が要約した意見（タイトルと中身）だけで、回答者の発言の原文（source_message_content）は出さない。
 * 集約レポートは、公開を許可しなかった回答も材料にする（同意事項は「すべての回答をAIが要約したレポート」）ため。
 * 原文を読めるのは、本人が公開を許可した個別レポートの会話ログだけにする。
 */
export function toPlazaReportOpinions(
  raw: unknown,
  publicReportIds: ReadonlyMap<string, string>
): PlazaReportOpinion[] {
  return parseRepresentativeOpinions(raw).map(
    ({ sessionId, title, content, refId }) => ({
      title,
      content,
      refId,
      reportId: sessionId ? (publicReportIds.get(sessionId) ?? null) : null,
    })
  );
}

/** レポートの論点の行（topic_analysis_topics のうち、来訪者に見せる列） */
export type ReportTopicRow = {
  name: string;
  description_md: string;
  representative_opinions: unknown;
};

/**
 * レポートの論点の、引用リンクと代表的な意見が指すセッションの ID（公開している個別レポートを探すため）
 *
 * UUID の形でない ID は除く（uuid 列で絞るので、混ざると DB がエラーを返し、議題詳細が開けなくなる）。
 */
export function collectReportSessionIds(
  topics: readonly ReportTopicRow[]
): string[] {
  const ids = topics.flatMap((topic) => [
    ...extractReportReferenceSessionIds(topic.description_md),
    ...parseRepresentativeOpinions(topic.representative_opinions).flatMap(
      (opinion) => (opinion.sessionId ? [opinion.sessionId] : [])
    ),
  ]);
  return [...new Set(ids)].filter(isUuid);
}

/** 全体サマリ（summary_md）を、全体像と必須の2節に分ける。分けられなければそのまま。空なら null */
export function toPlazaReportSummary(
  summaryMd: string | null
): PlazaReportSummary | null {
  if (!summaryMd || summaryMd.trim() === "") return null;
  const sections = splitTopicSummaryMarkdown(summaryMd);
  return sections
    ? { kind: "sections", ...sections }
    : { kind: "whole", markdown: summaryMd.trim() };
}

/** レポートの状態を決めるのに読む、論点分析のバージョン（新しい順） */
export type ReportVersionRow = {
  id: string;
  status: string;
  summary_md: string | null;
  /** intermediate_results の sessions_count（JSON の値のまま） */
  sessions_count: unknown;
};

/**
 * 議題のレポートの欄に出すものを組み立てる。クローズしていない議題なら null（レポートを出さない）
 *
 * @param completedResponsesCount クローズ時点で完了した回答の数（完了したレポートが材料にした数を読めないときに使う）
 * @param completedTopics 完了した版の論点（完了していなければ空）
 * @param publicReportIds セッションの ID → 公開している個別レポートの ID
 */
export function buildPlazaTopicReport({
  topicStatus,
  versions,
  completedResponsesCount,
  completedTopics,
  publicReportIds,
}: {
  topicStatus: string;
  versions: readonly ReportVersionRow[];
  completedResponsesCount: number;
  completedTopics: readonly ReportTopicRow[];
  publicReportIds: ReadonlyMap<string, string>;
}): PlazaTopicReport | null {
  const state = resolveTopicReportState({
    topicStatus,
    completedResponsesCount,
    versions,
  });
  const status = plazaTopicReportStatus(state);
  if (!status) return null;

  const completed =
    state.kind === "completed"
      ? versions.find((version) => version.id === state.versionId)
      : undefined;
  const responsesCount =
    status === "no_responses"
      ? 0
      : ((completed
          ? readReportSessionsCount(completed.sessions_count)
          : null) ?? completedResponsesCount);

  return {
    status,
    responsesCount,
    insufficient:
      plazaTopicResponsesBadge(status, responsesCount) === "insufficient",
    content: completed
      ? {
          summary: toPlazaReportSummary(completed.summary_md),
          topics: completedTopics.map(
            (topic): PlazaReportTopic => ({
              name: topic.name,
              descriptionMd: rewriteReportReferences(
                topic.description_md,
                publicReportIds
              ),
              opinions: toPlazaReportOpinions(
                topic.representative_opinions,
                publicReportIds
              ),
            })
          ),
        }
      : null,
  };
}
