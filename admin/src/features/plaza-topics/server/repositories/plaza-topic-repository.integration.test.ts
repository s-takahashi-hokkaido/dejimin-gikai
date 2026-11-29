import {
  adminClient,
  cleanupTestFaction,
  cleanupTestInterviewTopic,
  cleanupTestUser,
  closedTopicColumns,
  createTestAccount,
  createTestFaction,
  createTestInterviewTopic,
  createTestTopicResponse,
  openTopicColumns,
  type TestUser,
} from "@test-utils/utils";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTopicAnalysisVersion } from "@/features/topic-analysis/server/services/topic-analysis-orchestrator";
import { TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS } from "@/features/topic-analysis/shared/utils/topic-analysis-start";
import { buildTopicWithdrawalRecords } from "../../shared/utils/topic-withdrawal";
import { runTopicReport } from "../services/topic-report-runner";
import {
  findTopicIdsAwaitingReport,
  withdrawPublishedTopic,
} from "./plaza-topic-repository";

/**
 * 運営者による議題の取り下げの結合テスト（P11）
 *
 * DB はローカルの Supabase を使う。LLM は呼ばない（取り下げた議題は分析を始めないため）。
 *
 * - オープン中の議題は、取り下げと同時にクローズし、作成者の1枠が空く
 * - クローズ済みの議題は、クローズの日時と理由を変えずに取り下げる
 * - 取り下げは変更履歴（admin_audit_logs）に、実行者と理由つきで残る
 * - 取り下げた議題のレポートは作らない（クローズ後の自動作成・定期実行の拾い直し・運営者の再実行のどれでも）
 * - 取り下げた議題・下書きは、もう一度取り下げられない
 */

let faction: { id: string };
let author: TestUser;
let operator: TestUser;
const topicIds: string[] = [];

const REASON = "個人を特定できる内容が含まれていたため";

function operatorActor() {
  return {
    id: operator.id,
    email: operator.email,
    role: "admin",
    factionId: null,
  };
}

beforeAll(async () => {
  faction = await createTestFaction();
  author = await createTestAccount({
    role: "legislator",
    factionId: faction.id,
    email: `withdraw-author-${Date.now()}@example.com`,
  });
  operator = await createTestAccount({
    role: "admin",
    email: `withdraw-operator-${Date.now()}@example.com`,
  });
});

afterEach(async () => {
  for (const id of topicIds.splice(0)) {
    await cleanupTestInterviewTopic(id);
  }
});

afterAll(async () => {
  await cleanupTestUser(author.id);
  await cleanupTestUser(operator.id);
  await cleanupTestFaction(faction.id);
});

/** 作成者の議題と、完了した回答を1件作る */
async function createAnsweredTopic(
  columns: Parameters<typeof createTestInterviewTopic>[1]
) {
  const topic = await createTestInterviewTopic(author.id, {
    title: "冬の除雪で、いちばん困っていることは何ですか",
    body_md: "## 聞きたいこと\n- 通学路のこと",
    ...columns,
  });
  topicIds.push(topic.id);
  const { data: config, error } = await adminClient
    .from("interview_configs")
    .insert({ interview_topic_id: topic.id, name: "取り下げテストの設定" })
    .select()
    .single();
  if (error) throw new Error(`interview_config 作成失敗: ${error.message}`);
  await createTestTopicResponse(config.id, {
    completedAt: new Date(Date.now() - 60 * 1000).toISOString(),
    report: null,
  });
  return topic;
}

async function readTopic(id: string) {
  const { data, error } = await adminClient
    .from("interview_topics")
    .select("status, closed_at, closed_reason, withdrawn_at, withdrawn_reason")
    .eq("id", id)
    .single();
  if (error) throw new Error(`議題の読み込み失敗: ${error.message}`);
  return data;
}

async function countVersions(topicId: string): Promise<number> {
  const { count, error } = await adminClient
    .from("topic_analysis_versions")
    .select("id", { count: "exact", head: true })
    .eq("interview_topic_id", topicId);
  if (error) throw new Error(`バージョンの数え上げ失敗: ${error.message}`);
  return count ?? 0;
}

describe("withdrawPublishedTopic", () => {
  it("オープン中の議題は、取り下げた日時にクローズし（理由は withdrawn）、作成者は次の議題をオープンできる", async () => {
    const topic = await createAnsweredTopic(openTopicColumns());
    const at = new Date();

    const outcome = await withdrawPublishedTopic(
      operatorActor(),
      topic.id,
      buildTopicWithdrawalRecords(REASON, at)
    );

    expect(outcome).toBe("withdrawn_and_closed");
    const after = await readTopic(topic.id);
    expect(after.status).toBe("closed");
    expect(after.closed_reason).toBe("withdrawn");
    expect(Date.parse(after.closed_at ?? "")).toBe(at.getTime());
    expect(Date.parse(after.withdrawn_at ?? "")).toBe(at.getTime());
    expect(after.withdrawn_reason).toBe(REASON);

    // オープンは1人1つ。取り下げでクローズしたので、1枠が空いている
    const next = await createTestInterviewTopic(author.id, openTopicColumns());
    topicIds.push(next.id);
    expect(next.status).toBe("open");
  });

  it("クローズ済みの議題は、クローズの日時と理由を変えずに取り下げる", async () => {
    const topic = await createAnsweredTopic(closedTopicColumns());

    const outcome = await withdrawPublishedTopic(
      operatorActor(),
      topic.id,
      buildTopicWithdrawalRecords(REASON, new Date())
    );

    expect(outcome).toBe("withdrawn");
    const after = await readTopic(topic.id);
    expect(after.status).toBe("closed");
    expect(after.closed_reason).toBe("manual");
    expect(after.closed_at).toBe(topic.closed_at);
    expect(after.withdrawn_reason).toBe(REASON);
  });

  it("変更履歴に、実行者（運営者）と理由つきで残る", async () => {
    const topic = await createAnsweredTopic(openTopicColumns());
    await withdrawPublishedTopic(
      operatorActor(),
      topic.id,
      buildTopicWithdrawalRecords(REASON, new Date())
    );

    const { data: logs, error } = await adminClient
      .from("admin_audit_logs")
      .select("action, actor_user_id, actor_email, actor_role, after_data")
      .eq("target_table", "interview_topics")
      .eq("target_id", topic.id)
      .eq("action", "interview_topics.update");
    expect(error).toBeNull();
    expect(logs).toHaveLength(1);
    const [log] = logs ?? [];
    expect(log).toMatchObject({
      actor_user_id: operator.id,
      actor_email: operator.email,
      actor_role: "admin",
      after_data: {
        status: "closed",
        closed_reason: "withdrawn",
        withdrawn_reason: REASON,
      },
    });
  });

  it("取り下げた議題・下書きは取り下げない（2回目は not_updated。理由も書き換わらない）", async () => {
    const topic = await createAnsweredTopic(closedTopicColumns());
    const records = buildTopicWithdrawalRecords(REASON, new Date());
    expect(
      await withdrawPublishedTopic(operatorActor(), topic.id, records)
    ).toBe("withdrawn");

    expect(
      await withdrawPublishedTopic(
        operatorActor(),
        topic.id,
        buildTopicWithdrawalRecords("別の理由", new Date())
      )
    ).toBe("not_updated");
    expect((await readTopic(topic.id)).withdrawn_reason).toBe(REASON);

    const draft = await createTestInterviewTopic(author.id);
    topicIds.push(draft.id);
    expect(
      await withdrawPublishedTopic(operatorActor(), draft.id, records)
    ).toBe("not_updated");
    expect((await readTopic(draft.id)).withdrawn_at).toBeNull();
  });
});

describe("取り下げた議題のレポート", () => {
  it("オープン中に取り下げた議題は、回答があってもレポートを作らない（自動・運営者の再実行とも）", async () => {
    const topic = await createAnsweredTopic(openTopicColumns());
    await withdrawPublishedTopic(
      operatorActor(),
      topic.id,
      buildTopicWithdrawalRecords(REASON, new Date())
    );

    expect(await runTopicReport(topic.id)).toEqual({ status: "withdrawn" });
    expect(
      await createTopicAnalysisVersion(topic.id, { mode: "manual" })
    ).toEqual({ status: "withdrawn" });
    expect(await countVersions(topic.id)).toBe(0);
  });

  it("定期実行の拾い直しに、取り下げた議題を入れない", async () => {
    const withdrawn = await createAnsweredTopic(closedTopicColumns());
    const kept = await createTestInterviewTopic(null, closedTopicColumns());
    topicIds.push(kept.id);
    const { data: config } = await adminClient
      .from("interview_configs")
      .insert({ interview_topic_id: kept.id, name: "取り下げテストの設定" })
      .select()
      .single();
    if (!config) throw new Error("interview_config 作成失敗");
    await createTestTopicResponse(config.id, {
      completedAt: new Date(Date.now() - 60 * 1000).toISOString(),
      report: null,
    });

    const before = await findTopicIdsAwaitingReport(
      TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS
    );
    expect(before).toContain(withdrawn.id);
    expect(before).toContain(kept.id);

    await withdrawPublishedTopic(
      operatorActor(),
      withdrawn.id,
      buildTopicWithdrawalRecords(REASON, new Date())
    );

    const after = await findTopicIdsAwaitingReport(
      TOPIC_ANALYSIS_MAX_AUTO_ATTEMPTS
    );
    expect(after).not.toContain(withdrawn.id);
    expect(after).toContain(kept.id);
  });
});
