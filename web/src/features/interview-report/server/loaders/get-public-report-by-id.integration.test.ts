import { randomUUID } from "node:crypto";
import {
  adminClient,
  cleanupTestBill,
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestBill,
  createTestInterviewMessages,
  createTestTopicInterviewData,
  createTestTopicResponse,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site.config";
import { loadPublicReportById } from "./get-public-report-by-id";
import { getReportWithMessages } from "./get-report-with-messages";

/**
 * 個別レポート（回答者1人ごと）の公開ページと会話ログを、実際の DB で確かめる（P10、K6）
 *
 * 議題のレポートは、クローズ後に本人と運営者が公開したものだけを、本人以外に出す。
 * オープン中は同意済みでも出さない。取り下げた議題・広場の機能フラグがオフのときも出さない。
 * 議案のレポートはこれまでどおり出し、公開していないレポートは 500 ではなく null（404）にする。
 *
 * 結合テストでは cookies() が空なので、getReportWithMessages は未ログインの来訪者として読む
 * （本人として読むときは getUser を差し替える）。
 */

const suffix = randomUUID().slice(0, 8);
const HOUR_MS = 60 * 60 * 1000;
const PLAZA_ON = { plazaEnabled: true };
/** 広場を切り戻した（フラグをオフにした）ときを確かめるために渡す */
const PLAZA_OFF = { plazaEnabled: false };
const createdTopicIds: string[] = [];
const createdBillIds: string[] = [];

const ownerId = randomUUID();
const reports = {
  closedPublished: "",
  closedUserOnly: "",
  closedAdminOnly: "",
  openPublished: "",
  openOwn: "",
  withdrawnPublished: "",
  billPublished: "",
  billPrivate: "",
};
let closedTopicTitle = "";

async function createTopicResponse(
  label: string,
  columns: Parameters<typeof createTestTopicInterviewData>[0],
  report: { isPublicByUser: boolean; isPublicByAdmin: boolean },
  userId?: string
) {
  const { topic, config } = await createTestTopicInterviewData({
    ...columns,
    title: `P10個別レポートテスト ${label} ${suffix}`,
  });
  createdTopicIds.push(topic.id);
  const response = await createTestTopicResponse(config.id, {
    completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
    userId,
    report: { ...report, summary: `要約 ${label}` },
  });
  await createTestInterviewMessages(response.session.id, 4);
  if (!response.report) throw new Error("レポートが作られていない");
  return { topic, reportId: response.report.id };
}

async function createBillReport(isPublic: boolean) {
  const bill = await createTestBill({
    name: `P10個別レポートテスト 議案 ${suffix}`,
  });
  createdBillIds.push(bill.id);
  const { data: config, error: configError } = await adminClient
    .from("interview_configs")
    .insert({ bill_id: bill.id, status: "public", name: "議案の設定" })
    .select()
    .single();
  if (configError || !config) throw new Error(configError?.message);
  const response = await createTestTopicResponse(config.id, {
    report: { isPublicByUser: isPublic, isPublicByAdmin: isPublic },
  });
  if (!response.report) throw new Error("レポートが作られていない");
  return response.report.id;
}

const closedColumns = () =>
  closedTopicColumns({
    closed_at: new Date(Date.now() - HOUR_MS).toISOString(),
  });
const published = { isPublicByUser: true, isPublicByAdmin: true };

beforeAll(async () => {
  const closed = await createTopicResponse(
    "closed",
    closedColumns(),
    published
  );
  reports.closedPublished = closed.reportId;
  closedTopicTitle = closed.topic.title;

  reports.closedUserOnly = (
    await createTopicResponse("userOnly", closedColumns(), {
      isPublicByUser: true,
      isPublicByAdmin: false,
    })
  ).reportId;
  reports.closedAdminOnly = (
    await createTopicResponse("adminOnly", closedColumns(), {
      isPublicByUser: false,
      isPublicByAdmin: true,
    })
  ).reportId;
  reports.openPublished = (
    await createTopicResponse("open", openTopicColumns(), published)
  ).reportId;
  reports.openOwn = (
    await createTopicResponse(
      "openOwn",
      openTopicColumns(),
      { isPublicByUser: false, isPublicByAdmin: false },
      ownerId
    )
  ).reportId;
  reports.withdrawnPublished = (
    await createTopicResponse("withdrawn", closedColumns(), published).then(
      async (result) => {
        const { error } = await adminClient
          .from("interview_topics")
          .update({
            withdrawn_at: new Date().toISOString(),
            withdrawn_reason: "テストのため取り下げ",
          })
          .eq("id", result.topic.id);
        if (error) throw new Error(error.message);
        return result;
      }
    )
  ).reportId;

  reports.billPublished = await createBillReport(true);
  reports.billPrivate = await createBillReport(false);
});

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
  for (const id of createdBillIds) {
    await cleanupTestBill(id);
  }
});

describe("loadPublicReportById（/report/[reportId]）", () => {
  it("クローズ後に本人と運営者が公開した議題のレポートは、議題の見出しと作成者つきで出す", async () => {
    const data = await loadPublicReportById(reports.closedPublished, PLAZA_ON);

    expect(data).toMatchObject({
      id: reports.closedPublished,
      summary: "要約 closed",
      subject: {
        ref: { kind: "topic" },
        title: closedTopicTitle,
        thumbnailUrl: null,
        author: { displayName: "テスト議員", factionName: "テスト会派" },
        topicStatus: "closed",
      },
    });
    // 回答者の発言（テストメッセージ 2・4）の文字数
    expect(data?.characterCount).toBe("テストメッセージ 2".length * 2);
  });

  it.each([
    ["オープン中の議題（同意済みでも）", "openPublished"],
    ["本人が公開を許可していない", "closedAdminOnly"],
    ["運営者が公開していない", "closedUserOnly"],
    ["取り下げた議題", "withdrawnPublished"],
  ] as const)("%s のレポートは出さない（null）", async (_, key) => {
    expect(await loadPublicReportById(reports[key], PLAZA_ON)).toBeNull();
  });

  it("広場の機能フラグがオフなら、公開した議題のレポートも出さない", async () => {
    expect(
      await loadPublicReportById(reports.closedPublished, PLAZA_OFF)
    ).toBeNull();
  });

  it("オプションを渡さなければ、本物のフラグ（siteConfig.features.plaza）で判定する", async () => {
    expect(await loadPublicReportById(reports.closedPublished)).toEqual(
      await loadPublicReportById(reports.closedPublished, {
        plazaEnabled: siteConfig.features.plaza,
      })
    );
  });

  it("議案の公開したレポートは、これまでどおり出す（フラグに関係しない）", async () => {
    const data = await loadPublicReportById(reports.billPublished);
    expect(data?.subject.ref.kind).toBe("bill");
    expect(data?.subject.title).toBe(`P10個別レポートテスト 議案 ${suffix}`);
  });

  it("公開していない・無いレポートと UUID でない ID は、例外にせず null（404）にする", async () => {
    await expect(loadPublicReportById(reports.billPrivate)).resolves.toBeNull();
    await expect(loadPublicReportById(randomUUID())).resolves.toBeNull();
    await expect(loadPublicReportById("not-a-uuid")).resolves.toBeNull();
  });
});

describe("getReportWithMessages（/report/[reportId]/chat-log）", () => {
  it("未ログインの来訪者も、クローズ後に公開した議題のレポートの会話ログを読める", async () => {
    const data = await getReportWithMessages(reports.closedPublished, PLAZA_ON);

    expect(data?.subject).toMatchObject({
      ref: { kind: "topic" },
      topicStatus: "closed",
    });
    expect(data?.messages).toHaveLength(4);
  });

  it.each([
    ["オープン中の議題（同意済みでも）", "openPublished"],
    ["運営者が公開していない", "closedUserOnly"],
    ["本人が公開を許可していない", "closedAdminOnly"],
    ["取り下げた議題", "withdrawnPublished"],
  ] as const)("%s の会話ログは、本人以外に出さない（null）", async (_, key) => {
    expect(await getReportWithMessages(reports[key], PLAZA_ON)).toBeNull();
  });

  it("本人は、オープン中でも自分の会話ログを読める", async () => {
    const data = await getReportWithMessages(reports.openOwn, {
      ...PLAZA_ON,
      getUser: async () => ({ data: { user: { id: ownerId } }, error: null }),
    });
    expect(data?.subject.topicStatus).toBe("open");
  });

  it("本人以外は、オープン中の他人の会話ログを読めない", async () => {
    expect(
      await getReportWithMessages(reports.openOwn, {
        ...PLAZA_ON,
        getUser: async () => ({
          data: { user: { id: randomUUID() } },
          error: null,
        }),
      })
    ).toBeNull();
  });
});
