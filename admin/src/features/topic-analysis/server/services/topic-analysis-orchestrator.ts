import "server-only";

import { openai } from "@ai-sdk/openai";
import {
  type InterviewSubjectRef,
  subjectFromTopic,
  subjectRefFromConfig,
} from "@dejimin-gikai/shared/interview-subject";
import type { LanguageModel } from "ai";
import { ANALYSIS_STEPS, TOPIC_ANALYSIS_MODEL } from "../../shared/constants";
import type {
  AnalysisSubject,
  FlatOpinion,
  IntermediateResults,
  PhaseData,
} from "../../shared/types";
import {
  readPhaseSubject,
  toPhaseSubjectFields,
} from "../../shared/utils/phase-subject";
import {
  resolveTopicAnalysisCutoff,
  TOPIC_NOT_CLOSED_MESSAGE,
} from "../../shared/utils/topic-analysis-cutoff";
import {
  decideTopicAnalysisStart,
  type TopicAnalysisStartMode,
} from "../../shared/utils/topic-analysis-start";
import {
  type CompletedInterviewReport,
  countCompletedInterviewSessions,
  createClassifications,
  createTopics,
  createTopicVersionUnlessActive,
  createVersion,
  fetchCompletedInterviewReports,
  fetchInterviewSubject,
  findInterviewTopicForAnalysis,
  findVersionById,
  findVersionStatusesBySubject,
  loadPhaseData,
  savePhaseData,
  updateVersionResult,
  updateVersionStatus,
  updateVersionStep,
} from "../repositories/topic-analysis-repository";
import { extractTopics } from "./step1-extract-topics";
import { mergeTopics } from "./step2-merge-topics";
import { classifyOpinions } from "./step3-classify-opinions";
import { generateTopicReports } from "./step4-generate-topic-reports";
import { generateOverallSummary } from "./step5-generate-summary";

/**
 * トピック解析（論点分析）パイプライン
 *
 * 対象は議案か、AIインタビュー広場の議題（D2 §6-5）。議案の分析の結果の形は変えない。
 * 議題では、プロンプトを議題向けにし（D3 §6）、回答が少ないときは件数に応じて LLM を呼ぶところを減らす（D3 §7）。
 */

/** 差し替えられる外部依存。テストでは LLM をモックにする */
export type TopicAnalysisDeps = {
  /** 省略すると TOPIC_ANALYSIS_MODEL を使う */
  model?: LanguageModel;
};

function resolveModel(deps: TopicAnalysisDeps | undefined): LanguageModel {
  return deps?.model ?? openai(TOPIC_ANALYSIS_MODEL);
}

/** 解析の材料が無いときの理由（議案はこれまでどおり、この例外で失敗にする） */
const NO_REPORTS_MESSAGE = "解析対象のインタビューレポートがありません";

// --- 議題の分析の始め方 ---

/** 議題の分析を始めた結果 */
export type TopicAnalysisStart =
  /** クローズ時点で完了したインタビューが0件。分析しない（「回答なし」と表示する。機能設計 §6-1） */
  | { status: "no_responses" }
  /** バージョンを作った。続けてパイプライン（フェーズ1から）を実行する */
  | { status: "created"; versionId: string }
  /** 作成中のバージョンがある。二重に走らせない */
  | { status: "in_progress" }
  /** 完了したバージョンがある。作り直さない（設計思想 2-5） */
  | { status: "already_completed" }
  /** 自動で試す回数（K9）を使い切った。運営者の再実行を待つ */
  | { status: "attempts_exhausted" }
  /** 運営者が議題を取り下げた。レポートは来訪者に出さないので作らない（P11。DB のトリガーでも止める） */
  | { status: "withdrawn" };

/** 議題を読み、分析に含める回答の締め切り（クローズ日時）を返す。クローズしていなければ例外 */
async function loadClosedTopic(topicId: string) {
  const topic = await findInterviewTopicForAnalysis(topicId);
  if (!topic) {
    throw new Error(`Interview topic not found: ${topicId}`);
  }
  const cutoff = resolveTopicAnalysisCutoff(topic);
  if (cutoff === null) {
    throw new Error(TOPIC_NOT_CLOSED_MESSAGE);
  }
  return { topic, cutoff };
}

/**
 * 議題の論点分析のバージョンを作る（クローズ・自動の再実行・運営者の再実行から呼ぶ。P9）
 *
 * - クローズしていない議題は例外にする（オープン中に分析しない。設計思想 2-5。DB のトリガーでも止める）
 * - 取り下げた議題には作らない（`withdrawn`。P11。運営者の再実行でも作らない。DB のトリガーでも止める）
 * - 作成中・完了のバージョンがあれば作らない（二重に走らせない・作り直さない。DB の部分ユニークインデックスでも止める）
 * - `mode: "auto"` では、試した回数が上限（K9: 最初の1回と自動の再実行2回）に達していたら作らない
 * - クローズ時点で完了したインタビューが0件なら、バージョンを作らずに `no_responses` を返す
 */
export async function createTopicAnalysisVersion(
  topicId: string,
  { mode = "auto" }: { mode?: TopicAnalysisStartMode } = {}
): Promise<TopicAnalysisStart> {
  const subject: InterviewSubjectRef = { kind: "topic", id: topicId };
  const { topic, cutoff } = await loadClosedTopic(topicId);
  if (topic.withdrawn_at !== null) {
    return { status: "withdrawn" };
  }

  const decision = decideTopicAnalysisStart(
    await findVersionStatusesBySubject(subject),
    mode
  );
  if (decision !== "start") {
    return { status: decision };
  }

  const completedCount = await countCompletedInterviewSessions(subject, {
    completedBefore: cutoff,
  });
  if (completedCount === 0) {
    return { status: "no_responses" };
  }

  let version: Awaited<ReturnType<typeof createTopicVersionUnlessActive>>;
  try {
    version = await createTopicVersionUnlessActive(topicId);
  } catch (error) {
    // 確かめてから作るまでの間に取り下げられると、DB のトリガー（guard_topic_analysis_version_subject）が止める。
    // そのときは例外にせず、確かめた時点で取り下げていた場合と同じ結果にする
    const latest = await findInterviewTopicForAnalysis(topicId);
    if (latest && latest.withdrawn_at !== null) {
      return { status: "withdrawn" };
    }
    throw error;
  }
  if (!version) {
    // 確かめてから作るまでの間に、別の経路が先に作った
    return { status: "in_progress" };
  }
  return { status: "created", versionId: version.id };
}

/** 同期実行の結果 */
export type TopicAnalysisRunResult =
  | Exclude<TopicAnalysisStart, { status: "created" }>
  | { status: "completed"; versionId: string };

/**
 * バージョンを作成し、パイプラインを同期で実行する（互換ラッパー）
 */
export async function runTopicAnalysis(
  subject: InterviewSubjectRef,
  deps?: TopicAnalysisDeps
): Promise<TopicAnalysisRunResult> {
  let versionId: string;
  if (subject.kind === "topic") {
    const start = await createTopicAnalysisVersion(subject.id);
    if (start.status !== "created") {
      return start;
    }
    versionId = start.versionId;
  } else {
    versionId = (await createVersion(subject)).id;
  }

  await executeAnalysisPipeline(versionId, subject, deps);
  return { status: "completed", versionId };
}

// --- Phase 内部ステップランナー（private） ---

/** 分析の材料（対象の中身と、完了したインタビューのレポート） */
type AnalysisSource = {
  subject: AnalysisSubject;
  reports: CompletedInterviewReport[];
  /** 完了したインタビューの数（PhaseData.sessions_count の説明を参照） */
  sessionsCount: number;
};

async function fetchAnalysisSource(
  subject: InterviewSubjectRef
): Promise<AnalysisSource> {
  if (subject.kind === "topic") {
    // 分析の対象は、クローズ時点で完了しているインタビューだけ（機能設計 §6-1）
    const { topic, cutoff } = await loadClosedTopic(subject.id);
    const { completedSessionsCount, reports } =
      await fetchCompletedInterviewReports(subject, {
        completedBefore: cutoff,
      });
    return {
      subject: subjectFromTopic(topic),
      reports,
      sessionsCount: completedSessionsCount,
    };
  }

  const [billSubject, { reports }] = await Promise.all([
    fetchInterviewSubject(subject),
    fetchCompletedInterviewReports(subject),
  ]);
  // 議案は従来どおり、意見のあるレポートの数を数える
  return { subject: billSubject, reports, sessionsCount: reports.length };
}

/**
 * バージョンの対象が、呼び出しで渡された対象と同じかを確かめる
 *
 * フェーズの API ルートは body の対象でプロンプトと引用リンクを選ぶので、各フェーズの最初に確かめる
 */
async function assertVersionSubject(
  versionId: string,
  subject: InterviewSubjectRef
): Promise<void> {
  const version = await findVersionById(versionId);
  if (!version) {
    throw new Error(`Topic analysis version not found: ${versionId}`);
  }
  const versionSubject = subjectRefFromConfig(version);
  if (
    versionSubject.kind !== subject.kind ||
    versionSubject.id !== subject.id
  ) {
    throw new Error("バージョンの対象と、指定された対象が一致しません");
  }
}

/**
 * Phase 1: データ取得 → トピック抽出 → トピック統合 (Steps 1-3)
 */
async function runPhase1Steps(
  versionId: string,
  subjectRef: InterviewSubjectRef,
  model: LanguageModel
): Promise<PhaseData> {
  // Step 1: データ取得
  await updateVersionStep(versionId, ANALYSIS_STEPS.FETCH_DATA.label);
  console.log("[TopicAnalysis] Step 1: Fetching data...");
  await assertVersionSubject(versionId, subjectRef);
  const { subject, reports, sessionsCount } =
    await fetchAnalysisSource(subjectRef);

  if (sessionsCount === 0) {
    throw new Error(NO_REPORTS_MESSAGE);
  }

  const flatOpinions: FlatOpinion[] = [];
  for (const report of reports) {
    for (let i = 0; i < report.opinions.length; i++) {
      flatOpinions.push({
        interview_report_id: report.report_id,
        session_id: report.session_id,
        opinion_index: i,
        title: report.opinions[i].title,
        content: report.opinions[i].content,
        source_message_id: report.opinions[i].source_message_id ?? null,
        source_message_content:
          report.opinions[i].source_message_content ?? null,
        role: report.role,
        role_title: report.role_title,
      });
    }
  }

  const validSessionIds = [...new Set(reports.map((r) => r.session_id))];

  // Step 2: トピック抽出（意見が0件なら、バッチが無いので LLM を呼ばない）
  await updateVersionStep(versionId, ANALYSIS_STEPS.EXTRACT_TOPICS.label);
  console.log(
    `[TopicAnalysis] Step 2: Extracting topics from ${flatOpinions.length} opinions...`
  );
  const rawTopics = await extractTopics(flatOpinions, subject, model);

  // Step 3: トピック統合
  // 議題では、統合するトピックが無ければ LLM を呼ばない（空の一覧から存在しない論点を作らせない。D3 §7）。
  // 議案は従来どおり呼ぶ
  await updateVersionStep(versionId, ANALYSIS_STEPS.MERGE_TOPICS.label);
  console.log(
    `[TopicAnalysis] Step 3: Merging ${rawTopics.length} raw topics...`
  );
  const mergedTopicNames =
    subject.ref.kind === "topic" && rawTopics.length === 0
      ? []
      : await mergeTopics(rawTopics, subject, model);

  return {
    flat_opinions: flatOpinions,
    ...toPhaseSubjectFields(subject),
    valid_session_ids: validSessionIds,
    raw_topics: rawTopics,
    merged_topic_names: mergedTopicNames,
    sessions_count: sessionsCount,
    opinions_count: flatOpinions.length,
  };
}

/**
 * Phase 2: 意見分類 (Step 4)
 */
async function runPhase2Steps(
  versionId: string,
  subjectRef: InterviewSubjectRef,
  phaseData: PhaseData,
  model: LanguageModel
): Promise<PhaseData> {
  await assertVersionSubject(versionId, subjectRef);
  const flatOpinions = phaseData.flat_opinions!;
  const mergedTopicNames = phaseData.merged_topic_names!;
  const subject = readPhaseSubject(phaseData, subjectRef);

  // Step 4: 意見分類
  // 議題では、分類先の論点が無ければ LLM を呼ばない（意見が0件のときは、バッチが無いのでもともと呼ばない）
  await updateVersionStep(versionId, ANALYSIS_STEPS.CLASSIFY_OPINIONS.label);
  console.log(
    `[TopicAnalysis] Step 4: Classifying ${flatOpinions.length} opinions into ${mergedTopicNames.length} topics...`
  );
  const classifications =
    subject.ref.kind === "topic" && mergedTopicNames.length === 0
      ? []
      : await classifyOpinions(flatOpinions, mergedTopicNames, subject, model);

  return {
    ...phaseData,
    classifications,
  };
}

/**
 * Phase 3: レポート生成 → サマリ生成 → 結果保存 (Steps 5-7)
 */
async function runPhase3Steps(
  versionId: string,
  subjectRef: InterviewSubjectRef,
  phaseData: PhaseData,
  model: LanguageModel
): Promise<void> {
  await assertVersionSubject(versionId, subjectRef);
  const flatOpinions = phaseData.flat_opinions!;
  const mergedTopicNames = phaseData.merged_topic_names!;
  const subject = readPhaseSubject(phaseData, subjectRef);
  const validSessionIds = new Set(phaseData.valid_session_ids!);
  const classifications = phaseData.classifications!;

  // トピックごとの意見をグループ化
  const topicOpinionsMap = new Map<string, FlatOpinion[]>();
  for (const topicName of mergedTopicNames) {
    topicOpinionsMap.set(topicName, []);
  }
  for (const c of classifications) {
    const opinion = flatOpinions.find(
      (o) =>
        o.interview_report_id === c.interview_report_id &&
        o.opinion_index === c.opinion_index
    );
    if (opinion) {
      for (const topicName of c.topic_names) {
        const list = topicOpinionsMap.get(topicName);
        if (list) {
          list.push(opinion);
        }
      }
    }
  }

  // 意見が0件のトピックを除外
  const activeTopics = mergedTopicNames.filter(
    (name) => (topicOpinionsMap.get(name)?.length ?? 0) > 0
  );

  // 論点に分類された意見を寄せた回答の数（議題の全体サマリで、回答1件の扱いを決める。D3 §7）
  const respondentsCount = new Set(
    activeTopics.flatMap((name) =>
      (topicOpinionsMap.get(name) ?? []).map((o) => o.session_id)
    )
  ).size;

  // Step 5: トピックレポート生成
  await updateVersionStep(versionId, ANALYSIS_STEPS.GENERATE_REPORTS.label);
  console.log("[TopicAnalysis] Step 5: Generating topic reports...");
  const topicInputs = activeTopics.map((name) => ({
    topicName: name,
    opinions: topicOpinionsMap.get(name) ?? [],
  }));

  const topicReports = await generateTopicReports(
    topicInputs,
    subject,
    validSessionIds,
    model
  );

  // Step 6: 全体サマリ生成
  await updateVersionStep(versionId, ANALYSIS_STEPS.GENERATE_SUMMARY.label);
  console.log("[TopicAnalysis] Step 6: Generating summary...");
  const summaryMd = await generateOverallSummary({
    topics: topicReports.map((r) => ({
      name: r.name,
      description_md: r.description_md,
      opinionsCount: topicOpinionsMap.get(r.name)?.length ?? 0,
    })),
    subject,
    totalOpinionsCount: flatOpinions.length,
    totalSessionsCount: phaseData.sessions_count!,
    respondentsCount,
    model,
  });

  // Step 7: 結果保存
  await updateVersionStep(versionId, ANALYSIS_STEPS.SAVE_RESULTS.label);
  console.log("[TopicAnalysis] Step 7: Saving results to DB...");

  const createdTopics = await createTopics(
    versionId,
    topicReports.map((r, i) => ({
      name: r.name,
      description_md: r.description_md,
      representative_opinions: r.representative_opinions,
      sort_order: i,
    }))
  );

  const topicNameToId = new Map<string, string>();
  for (const topic of createdTopics) {
    topicNameToId.set(topic.name, topic.id);
  }

  const classificationRows: Array<{
    interview_report_id: string;
    topic_id: string;
    opinion_index: number;
  }> = [];

  for (const c of classifications) {
    for (const topicName of c.topic_names) {
      const topicId = topicNameToId.get(topicName);
      if (topicId) {
        classificationRows.push({
          interview_report_id: c.interview_report_id,
          topic_id: topicId,
          opinion_index: c.opinion_index,
        });
      }
    }
  }

  if (classificationRows.length > 0) {
    await createClassifications(versionId, classificationRows);
  }

  const intermediateResults: IntermediateResults = {
    step1_raw_topics: phaseData.raw_topics!,
    step2_merged_topics: mergedTopicNames,
    step3_classifications: classifications,
    opinions_count: flatOpinions.length,
    sessions_count: phaseData.sessions_count!,
  };

  await updateVersionResult(versionId, summaryMd, intermediateResults);

  console.log(`[TopicAnalysis] Completed successfully. Version: ${versionId}`);
}

// --- API route 用エントリポイント ---

/**
 * Phase 1 を実行し、結果を phase_data に保存する
 */
export async function executePhase1(
  versionId: string,
  subject: InterviewSubjectRef,
  deps?: TopicAnalysisDeps
): Promise<void> {
  try {
    await updateVersionStatus(versionId, "running");
    const phaseData = await runPhase1Steps(
      versionId,
      subject,
      resolveModel(deps)
    );
    await savePhaseData(versionId, phaseData);
    console.log(`[TopicAnalysis] Phase 1 completed. Version: ${versionId}`);
  } catch (error) {
    console.error("[TopicAnalysis] Phase 1 failed:", error);
    const errorMessage =
      error instanceof Error ? error.message : "不明なエラー";
    await updateVersionStatus(versionId, "failed", errorMessage);
    throw error;
  }
}

/**
 * Phase 2 を実行し、結果を phase_data に保存する
 */
export async function executePhase2(
  versionId: string,
  subject: InterviewSubjectRef,
  deps?: TopicAnalysisDeps
): Promise<void> {
  try {
    const phaseData = await loadPhaseData(versionId);
    const updatedPhaseData = await runPhase2Steps(
      versionId,
      subject,
      phaseData,
      resolveModel(deps)
    );
    await savePhaseData(versionId, updatedPhaseData);
    console.log(`[TopicAnalysis] Phase 2 completed. Version: ${versionId}`);
  } catch (error) {
    console.error("[TopicAnalysis] Phase 2 failed:", error);
    const errorMessage =
      error instanceof Error ? error.message : "不明なエラー";
    await updateVersionStatus(versionId, "failed", errorMessage);
    throw error;
  }
}

/**
 * Phase 3 を実行し、結果を保存して完了にする
 */
export async function executePhase3(
  versionId: string,
  subject: InterviewSubjectRef,
  deps?: TopicAnalysisDeps
): Promise<void> {
  try {
    const phaseData = await loadPhaseData(versionId);
    await runPhase3Steps(versionId, subject, phaseData, resolveModel(deps));
    console.log(`[TopicAnalysis] Phase 3 completed. Version: ${versionId}`);
  } catch (error) {
    console.error("[TopicAnalysis] Phase 3 failed:", error);
    const errorMessage =
      error instanceof Error ? error.message : "不明なエラー";
    await updateVersionStatus(versionId, "failed", errorMessage);
    throw error;
  }
}

/**
 * 全フェーズを同期的に順次実行する（後方互換・ローカル開発用）
 */
export async function executeAnalysisPipeline(
  versionId: string,
  subject: InterviewSubjectRef,
  deps?: TopicAnalysisDeps
) {
  const model = resolveModel(deps);
  try {
    await updateVersionStatus(versionId, "running");

    const phase1Data = await runPhase1Steps(versionId, subject, model);
    const phase2Data = await runPhase2Steps(
      versionId,
      subject,
      phase1Data,
      model
    );
    await runPhase3Steps(versionId, subject, phase2Data, model);

    console.log(
      `[TopicAnalysis] Completed successfully. Version: ${versionId}`
    );
  } catch (error) {
    console.error("[TopicAnalysis] Failed:", error);
    const errorMessage =
      error instanceof Error ? error.message : "不明なエラー";
    await updateVersionStatus(versionId, "failed", errorMessage);
    throw error;
  }
}
