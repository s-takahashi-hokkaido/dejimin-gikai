import {
  adminClient,
  cleanupTestFaction,
  cleanupTestInterviewTopic,
  cleanupTestUser,
  closedTopicColumns,
  createTestAccount,
  createTestFaction,
  createTestInterviewTopic,
  createTestUser,
  openTopicColumns,
  type TestUser,
} from "@test-utils/utils";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { updateVersionResult } from "@/features/topic-analysis/server/repositories/topic-analysis-repository";
import { createTopicAnalysisVersion } from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import {
  TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS,
  TOPIC_ANALYSIS_STALE_MESSAGE,
  TOPIC_ANALYSIS_STALE_MINUTES,
} from "@/features/topic-analysis/shared/utils/topic-analysis-start";
import {
  callsOf,
  createTopicAnalysisMockModel,
} from "@/test-utils/topic-analysis-mock-model";
import { buildTopicManualCloseRecord } from "../../shared/utils/topic-lifecycle";
import { closeOwnOpenTopic } from "../repositories/plaza-topic-repository";
import {
  prepareScheduledTopicReports,
  runScheduledTopicReports,
  runTopicReport,
  runTopicReportVersion,
} from "./topic-report-runner";

/**
 * クローズ時の自動レポートと自動クローズの結合テスト（P9）
 *
 * DB はローカルの Supabase を使い、LLM と web のキャッシュの更新は差し替える。
 * 定期実行（prepareScheduledTopicReports）はローカルの DB にある議題すべてを相手にするので、
 * 結果は「このテストで作った議題が含まれるか」で確かめる。
 */

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const OPINIONS = [
  { title: "朝の除雪が遅い", content: "通学の時間に間に合わない" },
  { title: "費用は市が持つべき", content: "町内会の負担が大きい" },
];

let respondent: TestUser;
let faction: { id: string };
let author: TestUser;
const topicIds: string[] = [];

beforeAll(async () => {
  respondent = await createTestUser();
  faction = await createTestFaction();
  author = await createTestAccount({
    role: "legislator",
    factionId: faction.id,
    email: `topic-report-author-${Date.now()}@example.com`,
  });
});

afterEach(async () => {
  for (const id of topicIds.splice(0)) {
    await cleanupTestInterviewTopic(id);
  }
});

afterAll(async () => {
  await cleanupTestUser(respondent.id);
  await cleanupTestUser(author.id);
  await cleanupTestFaction(faction.id);
});

/** 議題とインタビュー設定を作る */
async function createTopicWithConfig(
  columns: Parameters<typeof createTestInterviewTopic>[1],
  authorUserId: string | null = null
) {
  const topic = await createTestInterviewTopic(authorUserId, {
    title: "冬の除雪で、いちばん困っていることは何ですか",
    body_md: "## 聞きたいこと\n- 通学路のこと",
    ...columns,
  });
  topicIds.push(topic.id);
  const { data: config, error } = await adminClient
    .from("interview_configs")
    .insert({ interview_topic_id: topic.id, name: "テストのインタビュー設定" })
    .select()
    .single();
  if (error) throw new Error(`interview_config 作成失敗: ${error.message}`);
  return { topic, config };
}

/** 完了したインタビューと、そのレポートを作る */
async function addResponses(
  configId: string,
  count: number,
  completedAt = new Date(Date.now() - 10 * MINUTE_MS)
) {
  for (let i = 0; i < count; i++) {
    const { data: session, error } = await adminClient
      .from("interview_sessions")
      .insert({
        interview_config_id: configId,
        user_id: respondent.id,
        started_at: new Date(
          completedAt.getTime() - 30 * MINUTE_MS
        ).toISOString(),
        completed_at: completedAt.toISOString(),
      })
      .select()
      .single();
    if (error) throw new Error(`interview_session 作成失敗: ${error.message}`);
    const { error: reportError } = await adminClient
      .from("interview_report")
      .insert({
        interview_session_id: session.id,
        opinions: OPINIONS,
        role: "daily_life_affected",
        role_title: "子育て中の親",
      });
    if (reportError) {
      throw new Error(`interview_report 作成失敗: ${reportError.message}`);
    }
  }
}

/** クローズした議題に、完了した回答を付けて作る */
async function createClosedTopicWithResponses(count: number) {
  const { topic, config } = await createTopicWithConfig(closedTopicColumns());
  await addResponses(config.id, count);
  return topic;
}

async function loadVersions(topicId: string) {
  const { data, error } = await adminClient
    .from("topic_analysis_versions")
    .select("id, version, status, error_message, summary_md")
    .eq("interview_topic_id", topicId)
    .order("version");
  if (error) throw new Error(error.message);
  return data;
}

async function loadTopic(topicId: string) {
  const { data, error } = await adminClient
    .from("interview_topics")
    .select("status, closed_at, closed_reason")
    .eq("id", topicId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** 全体サマリ（step5）を何回呼んだか（分析を何回最後まで走らせようとしたか） */
function countSummaryCalls(
  model: ReturnType<typeof createTopicAnalysisMockModel>
) {
  return callsOf(model).filter((call) => call.step === "topic_summary").length;
}

function fakeDeps(model = createTopicAnalysisMockModel()) {
  return { model, invalidateWebCache: vi.fn(async () => {}) };
}

describe("クローズ後のレポートの作成（runTopicReport）", () => {
  it("作成者が手動でクローズした議題の、レポートを作って完了する", async () => {
    const { topic, config } = await createTopicWithConfig(
      openTopicColumns(),
      author.id
    );
    await addResponses(config.id, 2);

    // 作成者のクローズ（closeTopic の Server Action と同じ書き込み）
    const closed = await closeOwnOpenTopic(
      {
        id: author.id,
        email: author.email,
        role: "legislator",
        factionId: faction.id,
      },
      topic.id,
      buildTopicManualCloseRecord(new Date())
    );
    expect(closed).toBe(true);

    const deps = fakeDeps();
    const result = await runTopicReport(topic.id, deps);

    expect(result.status).toBe("completed");
    const versions = await loadVersions(topic.id);
    expect(versions.map((v) => v.status)).toEqual(["completed"]);
    expect(versions[0].summary_md).toContain("## 立場を越えて一致している点");
    // 完了したら web のキャッシュを更新する（レポートは自動で公開される）
    expect(deps.invalidateWebCache).toHaveBeenCalledTimes(1);
  });

  it("完了した回答が0件なら、分析せずに「回答なし」で終わる", async () => {
    const { topic } = await createTopicWithConfig(closedTopicColumns());
    const deps = fakeDeps();

    const result = await runTopicReport(topic.id, deps);

    expect(result.status).toBe("no_responses");
    expect(await loadVersions(topic.id)).toEqual([]);
    expect(deps.model.doGenerateCalls).toHaveLength(0);
  });

  it("失敗したら自動で作り直し、成功したところで止める", async () => {
    const topic = await createClosedTopicWithResponses(2);
    const deps = fakeDeps(
      createTopicAnalysisMockModel({ failTopicSummaryTimes: 1 })
    );

    const result = await runTopicReport(topic.id, deps);

    expect(result.status).toBe("completed");
    const versions = await loadVersions(topic.id);
    expect(versions.map((v) => v.status)).toEqual(["failed", "completed"]);
    expect(countSummaryCalls(deps.model)).toBe(2);
  });

  it("自動の再実行は2回まで。3回失敗したら失敗のまま残す（K9）", async () => {
    const topic = await createClosedTopicWithResponses(2);
    const deps = fakeDeps(
      createTopicAnalysisMockModel({ failTopicSummaryTimes: 100 })
    );

    const result = await runTopicReport(topic.id, deps);

    expect(result.status).toBe("attempts_exhausted");
    const versions = await loadVersions(topic.id);
    expect(versions.map((v) => v.status)).toEqual(
      Array(TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS).fill("failed")
    );
    expect(countSummaryCalls(deps.model)).toBe(3);

    // もう一度自動で呼ばれても（定期実行など）、作り直さない
    const again = await runTopicReport(topic.id, deps);
    expect(again.status).toBe("attempts_exhausted");
    expect(await loadVersions(topic.id)).toHaveLength(3);
  });

  it("運営者は、自動の再実行を使い切った後も再実行できる", async () => {
    const topic = await createClosedTopicWithResponses(2);
    await runTopicReport(
      topic.id,
      fakeDeps(createTopicAnalysisMockModel({ failTopicSummaryTimes: 100 }))
    );

    // retryTopicReport の Server Action と同じ順に呼ぶ
    const start = await createTopicAnalysisVersion(topic.id, {
      mode: "manual",
    });
    if (start.status !== "created") throw new Error(start.status);
    const deps = fakeDeps();
    const succeeded = await runTopicReportVersion(
      topic.id,
      start.versionId,
      deps
    );

    expect(succeeded).toBe(true);
    const versions = await loadVersions(topic.id);
    expect(versions.map((v) => v.status)).toEqual([
      "failed",
      "failed",
      "failed",
      "completed",
    ]);
    expect(deps.invalidateWebCache).toHaveBeenCalledTimes(1);
  });

  it("完了したレポートは、自動でも運営者でも作り直さない", async () => {
    const topic = await createClosedTopicWithResponses(2);
    await runTopicReport(topic.id, fakeDeps());

    const deps = fakeDeps();
    expect((await runTopicReport(topic.id, deps)).status).toBe(
      "already_completed"
    );
    expect(
      (await createTopicAnalysisVersion(topic.id, { mode: "manual" })).status
    ).toBe("already_completed");
    expect(deps.model.doGenerateCalls).toHaveLength(0);
    expect(await loadVersions(topic.id)).toHaveLength(1);
  });

  it("同時に2回始めても、分析は1つしか走らない", async () => {
    const topic = await createClosedTopicWithResponses(2);
    const deps = fakeDeps();

    const results = await Promise.all([
      runTopicReport(topic.id, deps),
      runTopicReport(topic.id, deps),
    ]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe("completed");
    expect(["in_progress", "already_completed"]).toContain(statuses[1]);
    expect((await loadVersions(topic.id)).map((v) => v.status)).toEqual([
      "completed",
    ]);
    expect(countSummaryCalls(deps.model)).toBe(1);
  });

  it("運営者の再実行も、作成中のレポートがあれば始めない", async () => {
    const topic = await createClosedTopicWithResponses(2);
    const start = await createTopicAnalysisVersion(topic.id);
    expect(start.status).toBe("created");

    expect(
      (await createTopicAnalysisVersion(topic.id, { mode: "manual" })).status
    ).toBe("in_progress");
  });
});

describe("定期実行（prepareScheduledTopicReports → runScheduledTopicReports）", () => {
  /** オープンから31日たち、期限を1日過ぎた議題 */
  function expiredColumns(now: Date) {
    const openedAt = new Date(now.getTime() - 31 * DAY_MS);
    return openTopicColumns({
      opened_at: openedAt.toISOString(),
      closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
    });
  }

  it("期限切れの議題をクローズし、レポートの作成を始める", async () => {
    const now = new Date();
    const expired = await createTopicWithConfig(expiredColumns(now));
    await addResponses(expired.config.id, 2);
    const notYet = await createTopicWithConfig(
      openTopicColumns({
        opened_at: new Date(now.getTime() - 29 * DAY_MS).toISOString(),
        closes_at: new Date(now.getTime() + DAY_MS).toISOString(),
      })
    );
    const invalidateWebCache = vi.fn(async () => {});

    const plan = await prepareScheduledTopicReports(now, {
      invalidateWebCache,
    });

    expect(plan.closedTopicIds).toContain(expired.topic.id);
    expect(plan.closedTopicIds).not.toContain(notYet.topic.id);
    expect(plan.closeFailedTopicIds).toEqual([]);
    expect(plan.reportTopicIds).toContain(expired.topic.id);
    expect(invalidateWebCache).toHaveBeenCalled();
    expect(await loadTopic(expired.topic.id)).toEqual({
      status: "closed",
      // クローズの日時は、期限ではなく実際にクローズした時刻
      closed_at: expect.any(String),
      closed_reason: "expired",
    });
    expect(
      Date.parse((await loadTopic(expired.topic.id)).closed_at ?? "")
    ).toBe(now.getTime());
    expect((await loadTopic(notYet.topic.id)).status).toBe("open");

    const deps = fakeDeps();
    await runScheduledTopicReports([expired.topic.id], deps);
    expect((await loadVersions(expired.topic.id)).map((v) => v.status)).toEqual(
      ["completed"]
    );
  });

  it("続けて2回呼んでも、クローズは1回、同じ議題の分析は1つだけ", async () => {
    const now = new Date();
    const expired = await createTopicWithConfig(expiredColumns(now));
    await addResponses(expired.config.id, 2);
    const noop = { invalidateWebCache: vi.fn(async () => {}) };

    const first = await prepareScheduledTopicReports(now, noop);
    const second = await prepareScheduledTopicReports(
      new Date(now.getTime() + MINUTE_MS),
      noop
    );

    expect(first.closedTopicIds).toContain(expired.topic.id);
    expect(second.closedTopicIds).not.toContain(expired.topic.id);
    // 1回目の分析が始まる前なら、2回目の洗い出しにも入る。それでも分析は1つしか走らない
    const deps = fakeDeps();
    await Promise.all([
      runScheduledTopicReports(
        first.reportTopicIds.filter((id) => id === expired.topic.id),
        deps
      ),
      runScheduledTopicReports(
        second.reportTopicIds.filter((id) => id === expired.topic.id),
        deps
      ),
    ]);

    expect((await loadVersions(expired.topic.id)).map((v) => v.status)).toEqual(
      ["completed"]
    );
    expect(countSummaryCalls(deps.model)).toBe(1);

    // 完了した後の定期実行では、もう洗い出さない
    const third = await prepareScheduledTopicReports(
      new Date(now.getTime() + 2 * MINUTE_MS),
      noop
    );
    expect(third.reportTopicIds).not.toContain(expired.topic.id);
  });

  it("回答が0件の期限切れの議題は、クローズして「回答なし」で終わる", async () => {
    const now = new Date();
    const expired = await createTopicWithConfig(expiredColumns(now));

    const plan = await prepareScheduledTopicReports(now, {
      invalidateWebCache: vi.fn(async () => {}),
    });
    expect(plan.closedTopicIds).toContain(expired.topic.id);
    // 回答なしの議題は、レポートを作る議題として洗い出さない
    expect(plan.reportTopicIds).not.toContain(expired.topic.id);

    // 洗い出しに入っていても（同時にクローズした場合など）、分析せずに終わる
    const deps = fakeDeps();
    await runScheduledTopicReports([expired.topic.id], deps);
    expect(await loadVersions(expired.topic.id)).toEqual([]);
    expect(deps.model.doGenerateCalls).toHaveLength(0);
  });

  it("作成中のまま進まなくなった分析を失敗にし、作り直しに回す", async () => {
    const now = new Date();
    const stuck = await createClosedTopicWithResponses(2);
    const recent = await createClosedTopicWithResponses(2);
    const staleAt = new Date(
      now.getTime() - (TOPIC_ANALYSIS_STALE_MINUTES + 1) * MINUTE_MS
    );
    const { data: stuckVersion } = await adminClient
      .from("topic_analysis_versions")
      .insert({
        interview_topic_id: stuck.id,
        version: 1,
        status: "running",
        updated_at: staleAt.toISOString(),
      })
      .select("id")
      .single();
    const { data: recentVersion } = await adminClient
      .from("topic_analysis_versions")
      .insert({ interview_topic_id: recent.id, version: 1, status: "running" })
      .select("id")
      .single();

    const plan = await prepareScheduledTopicReports(now, {
      invalidateWebCache: vi.fn(async () => {}),
    });

    expect(plan.staleVersionIds).toContain(stuckVersion?.id);
    expect(plan.staleVersionIds).not.toContain(recentVersion?.id);
    expect(plan.reportTopicIds).toContain(stuck.id);
    expect(plan.reportTopicIds).not.toContain(recent.id);
    const [failed] = await loadVersions(stuck.id);
    expect(failed).toMatchObject({
      status: "failed",
      error_message: TOPIC_ANALYSIS_STALE_MESSAGE,
    });
    expect((await loadVersions(recent.id))[0].status).toBe("running");

    await runScheduledTopicReports([stuck.id], fakeDeps());
    expect((await loadVersions(stuck.id)).map((v) => v.status)).toEqual([
      "failed",
      "completed",
    ]);
  });

  it("止まったとみなして失敗にした分析が後から走り終えても、完了に戻さない", async () => {
    const now = new Date();
    const topic = await createClosedTopicWithResponses(2);
    const { data: version } = await adminClient
      .from("topic_analysis_versions")
      .insert({
        interview_topic_id: topic.id,
        version: 1,
        status: "running",
        updated_at: new Date(
          now.getTime() - (TOPIC_ANALYSIS_STALE_MINUTES + 1) * MINUTE_MS
        ).toISOString(),
      })
      .select("id")
      .single();
    await prepareScheduledTopicReports(now, {
      invalidateWebCache: vi.fn(async () => {}),
    });

    // 止まっていたはずの分析が、最後の保存まで進んだ
    await expect(
      updateVersionResult(version?.id ?? "", "遅れて届いた全体サマリ", {
        step1_raw_topics: [],
        step2_merged_topics: [],
        step3_classifications: [],
        opinions_count: 0,
        sessions_count: 2,
      })
    ).rejects.toThrow("作成中ではなくなった");
    expect((await loadVersions(topic.id))[0]).toMatchObject({
      status: "failed",
      summary_md: null,
    });
  });

  it("クローズより後に完了した回答しか無い議題は、洗い出さない", async () => {
    const { topic, config } = await createTopicWithConfig(
      closedTopicColumns({
        closed_at: new Date(Date.now() - 60 * MINUTE_MS).toISOString(),
      })
    );
    await addResponses(config.id, 2, new Date());

    const plan = await prepareScheduledTopicReports(new Date(), {
      invalidateWebCache: vi.fn(async () => {}),
    });

    expect(plan.reportTopicIds).not.toContain(topic.id);
  });

  it("自動の再実行を使い切った議題は、洗い出さない", async () => {
    const topic = await createClosedTopicWithResponses(2);
    for (
      let version = 1;
      version <= TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS;
      version++
    ) {
      await adminClient
        .from("topic_analysis_versions")
        .insert({ interview_topic_id: topic.id, version, status: "failed" });
    }

    const plan = await prepareScheduledTopicReports(new Date(), {
      invalidateWebCache: vi.fn(async () => {}),
    });

    expect(plan.reportTopicIds).not.toContain(topic.id);
  });
});
