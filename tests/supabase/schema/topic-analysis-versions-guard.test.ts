import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  cleanupTestBill,
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestBill,
  createTestInterviewTopic,
  openTopicColumns,
  withdrawnTopicColumns,
} from "../utils";

/**
 * 議題の論点分析（レポート）を、クローズ後に1つだけ走らせる（マイグレーション 20261129090000。P9）
 *
 * - 議題ごとに、失敗したもの以外のバージョンは1つまで
 * - クローズしていない議題には、バージョンを作れない
 * - 取り下げた議題には、バージョンを作れない（マイグレーション 20261129150000。P11）
 * - 議案のバージョンには効かない
 */

const UNIQUE_VIOLATION = "23505";
const RULE_VIOLATION = "P0001";

type VersionStatus = "pending" | "running" | "completed" | "failed";

const createdTopicIds: string[] = [];

async function createTopic(
  overrides: Parameters<typeof createTestInterviewTopic>[1]
) {
  const topic = await createTestInterviewTopic(null, overrides);
  createdTopicIds.push(topic.id);
  return topic;
}

async function insertTopicVersion(
  topicId: string,
  version: number,
  status: VersionStatus = "pending"
) {
  return adminClient
    .from("topic_analysis_versions")
    .insert({ interview_topic_id: topicId, version, status })
    .select("id")
    .single();
}

afterEach(async () => {
  for (const id of createdTopicIds.splice(0)) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("topic_analysis_versions: 議題の分析は、失敗以外は1つまで", () => {
  it.each<VersionStatus>([
    "pending",
    "running",
    "completed",
  ])("%s のバージョンがあると、次のバージョンを作れない", async (status) => {
    const topic = await createTopic(closedTopicColumns());
    const { error: firstError } = await insertTopicVersion(topic.id, 1, status);
    expect(firstError).toBeNull();

    const { error } = await insertTopicVersion(topic.id, 2);
    expect(error?.code).toBe(UNIQUE_VIOLATION);
  });

  it("失敗したバージョンしか無ければ、次のバージョンを作れる", async () => {
    const topic = await createTopic(closedTopicColumns());
    await insertTopicVersion(topic.id, 1, "failed");
    await insertTopicVersion(topic.id, 2, "failed");

    const { error } = await insertTopicVersion(topic.id, 3);
    expect(error).toBeNull();
  });

  it("失敗したバージョンを、作成中に戻せない（ほかに作成中があるとき）", async () => {
    const topic = await createTopic(closedTopicColumns());
    const { data: failed } = await insertTopicVersion(topic.id, 1, "failed");
    await insertTopicVersion(topic.id, 2, "running");

    const { error } = await adminClient
      .from("topic_analysis_versions")
      .update({ status: "pending" })
      .eq("id", failed?.id ?? "");
    expect(error?.code).toBe(UNIQUE_VIOLATION);
  });

  it("別の議題のバージョンとは数えない", async () => {
    const first = await createTopic(closedTopicColumns());
    const second = await createTopic(closedTopicColumns());
    await insertTopicVersion(first.id, 1, "running");

    const { error } = await insertTopicVersion(second.id, 1, "running");
    expect(error).toBeNull();
  });
});

describe("topic_analysis_versions: クローズしていない議題は分析できない", () => {
  it.each([
    ["下書き", {}],
    ["オープン中", openTopicColumns()],
  ] as const)("%sの議題にはバージョンを作れない", async (_label, columns) => {
    const topic = await createTopic(columns);

    const { error } = await insertTopicVersion(topic.id, 1);
    expect(error?.code).toBe(RULE_VIOLATION);
    expect(error?.message).toBe("クローズしていない議題は論点分析できません");
  });

  it("バージョンを、クローズしていない議題に付け替えられない", async () => {
    const closed = await createTopic(closedTopicColumns());
    const open = await createTopic(openTopicColumns());
    const { data } = await insertTopicVersion(closed.id, 1, "failed");

    const { error } = await adminClient
      .from("topic_analysis_versions")
      .update({ interview_topic_id: open.id })
      .eq("id", data?.id ?? "");
    expect(error?.code).toBe(RULE_VIOLATION);
  });
});

describe("topic_analysis_versions: 取り下げた議題は分析できない（P11）", () => {
  it.each([
    [
      "オープン中に取り下げた（取り下げでクローズした）",
      withdrawnTopicColumns(),
    ],
    [
      "クローズ後に取り下げた",
      closedTopicColumns({
        withdrawn_at: new Date().toISOString(),
        withdrawn_reason: "テストのため取り下げ",
      }),
    ],
  ] as const)("%s議題にはバージョンを作れない", async (_label, columns) => {
    const topic = await createTopic(columns);

    const { error } = await insertTopicVersion(topic.id, 1);
    expect(error?.code).toBe(RULE_VIOLATION);
    expect(error?.message).toBe("取り下げた議題は論点分析できません");
  });

  it("取り下げる前に作ったバージョンは、取り下げた後も最後まで進められる", async () => {
    const topic = await createTopic(closedTopicColumns());
    const { data } = await insertTopicVersion(topic.id, 1, "running");
    const { error: withdrawError } = await adminClient
      .from("interview_topics")
      .update({
        withdrawn_at: new Date().toISOString(),
        withdrawn_reason: "テストのため取り下げ",
      })
      .eq("id", topic.id);
    expect(withdrawError).toBeNull();

    const { error } = await adminClient
      .from("topic_analysis_versions")
      .update({ status: "completed" })
      .eq("id", data?.id ?? "");
    expect(error).toBeNull();
  });
});

describe("topic_analysis_versions: 議案のバージョンには効かない", () => {
  let bill: { id: string };

  beforeAll(async () => {
    bill = await createTestBill();
  });

  afterAll(async () => {
    await cleanupTestBill(bill.id);
  });

  it("議案は、作成中・完了のバージョンがあっても次のバージョンを作れる", async () => {
    const { error: first } = await adminClient
      .from("topic_analysis_versions")
      .insert({ bill_id: bill.id, version: 1, status: "completed" });
    const { error: second } = await adminClient
      .from("topic_analysis_versions")
      .insert({ bill_id: bill.id, version: 2, status: "running" });
    const { error: third } = await adminClient
      .from("topic_analysis_versions")
      .insert({ bill_id: bill.id, version: 3, status: "pending" });

    expect([first, second, third]).toEqual([null, null, null]);
  });
});
