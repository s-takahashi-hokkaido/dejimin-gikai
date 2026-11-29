import { randomUUID } from "node:crypto";
import { TOPIC_SUMMARY_HEADINGS } from "@dejimin-gikai/shared/topic-report";
import {
  cleanupTestInterviewTopic,
  closedTopicColumns,
  createTestTopicInterviewData,
  createTestTopicReportVersion,
  createTestTopicResponse,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, describe, expect, it } from "vitest";
import {
  getPlazaTopicReport,
  loadPlazaTopicReport,
} from "./get-plaza-topic-report";

/**
 * 議題詳細のレポートの欄に出すものを、実際の DB で確かめる（P10）
 *
 * - 完了した版だけを出し、失敗・作成中の版の中身は出さない
 * - 回答0件は「回答なし」、9件と10件の境界で回答数不足が切り替わる
 * - 引用リンクは、クローズ後に公開した個別レポートへ張り替え、それ以外は外す（admin のパスを出さない）
 * - オープン中の議題では、レポートを出さない
 */

const suffix = randomUUID().slice(0, 8);
const HOUR_MS = 60 * 60 * 1000;
const createdTopicIds: string[] = [];
const closedAt = new Date(Date.now() - HOUR_MS).toISOString();

const SUMMARY_MD = [
  "全体像の文章。",
  `## ${TOPIC_SUMMARY_HEADINGS.agreements}`,
  "一致している点。",
  `## ${TOPIC_SUMMARY_HEADINGS.disagreements}`,
  "割れている点と理由。",
].join("\n\n");

async function createTopic(
  label: string,
  columns: Parameters<typeof createTestTopicInterviewData>[0]
) {
  const data = await createTestTopicInterviewData({
    ...columns,
    title: `P10レポートテスト ${label} ${suffix}`,
  });
  createdTopicIds.push(data.topic.id);
  return data;
}

const closedColumns = () => closedTopicColumns({ closed_at: closedAt });

/** クローズより前に完了した回答を count 件作る */
async function createResponses(configId: string, count: number) {
  const responses = [];
  for (let i = 0; i < count; i++) {
    responses.push(
      await createTestTopicResponse(configId, {
        completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
      })
    );
  }
  return responses;
}

afterAll(async () => {
  for (const id of createdTopicIds) {
    await cleanupTestInterviewTopic(id);
  }
});

describe("loadPlazaTopicReport", () => {
  it("回答0件なら「回答なし」で、中身は無い", async () => {
    const { topic } = await createTopic("0件", closedColumns());

    expect(await loadPlazaTopicReport(topic.id, closedAt)).toEqual({
      status: "no_responses",
      responsesCount: 0,
      insufficient: false,
      content: null,
    });
  });

  it("バージョンが無く回答があれば作成中。クローズより後に完了した回答・途中の回答は数えない", async () => {
    const { topic, config } = await createTopic("作成待ち", closedColumns());
    await createResponses(config.id, 2);
    await createTestTopicResponse(config.id, {
      completedAt: new Date().toISOString(),
    });
    await createTestTopicResponse(config.id, { completedAt: null });

    expect(await loadPlazaTopicReport(topic.id, closedAt)).toEqual({
      status: "in_progress",
      responsesCount: 2,
      insufficient: true,
      content: null,
    });
  });

  it("作成中の版があれば作成中。作成中の版の中身は出さない", async () => {
    const { topic, config } = await createTopic("作成中", closedColumns());
    await createResponses(config.id, 1);
    await createTestTopicReportVersion(topic.id, {
      status: "running",
      summaryMd: "途中まで書いた全体サマリ",
    });

    const report = await loadPlazaTopicReport(topic.id, closedAt);
    expect(report?.status).toBe("in_progress");
    expect(report?.content).toBeNull();
  });

  it("失敗した版しか無ければ失敗。失敗した版の中身は出さない", async () => {
    const { topic, config } = await createTopic("失敗", closedColumns());
    await createResponses(config.id, 1);
    await createTestTopicReportVersion(topic.id, {
      status: "failed",
      summaryMd: "途中まで書いた全体サマリ",
      sessionsCount: 1,
    });

    expect(await loadPlazaTopicReport(topic.id, closedAt)).toEqual({
      status: "failed",
      responsesCount: 1,
      insufficient: true,
      content: null,
    });
  });

  it.each([
    [9, true],
    [10, false],
  ])("完了したレポートの回答数が %i 件なら、回答数不足は %s", async (sessionsCount, insufficient) => {
    const { topic, config } = await createTopic(
      `${sessionsCount}件`,
      closedColumns()
    );
    await createResponses(config.id, 1);
    await createTestTopicReportVersion(topic.id, {
      status: "completed",
      summaryMd: SUMMARY_MD,
      sessionsCount,
    });

    const report = await loadPlazaTopicReport(topic.id, closedAt);
    expect(report).toMatchObject({
      status: "completed",
      responsesCount: sessionsCount,
      insufficient,
    });
  });

  it("完了した版（前に失敗した版があっても）の全体サマリと論点を出し、引用は公開した個別レポートだけに張る", async () => {
    const { topic, config } = await createTopic("完了", closedColumns());
    const [published, consentedOnly, privateResponse] = await Promise.all([
      createTestTopicResponse(config.id, {
        completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
        report: { isPublicByUser: true, isPublicByAdmin: true },
      }),
      createTestTopicResponse(config.id, {
        completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
        report: { isPublicByUser: true, isPublicByAdmin: false },
      }),
      createTestTopicResponse(config.id, {
        completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
      }),
    ]);
    const link = (refId: number, sessionId: string) =>
      `[インタビュー#${refId}](/plaza-topics/${topic.id}/responses/${sessionId})`;

    await createTestTopicReportVersion(topic.id, {
      version: 1,
      status: "failed",
    });
    await createTestTopicReportVersion(topic.id, {
      version: 2,
      status: "completed",
      summaryMd: SUMMARY_MD,
      sessionsCount: 3,
      topics: [
        {
          name: "除雪の時間帯",
          description_md: `朝の除雪を求める声 (${link(1, published.session.id)}, ${link(2, consentedOnly.session.id)}, ${link(3, privateResponse.session.id)})`,
          representative_opinions: [
            {
              session_id: published.session.id,
              opinion_title: "通学前に除雪を",
              opinion_content: "朝の通学時間までに歩道を除雪してほしい。",
              source_message_content: "うちの子が毎朝転びそうで",
              ref_id: 1,
            },
            {
              session_id: privateResponse.session.id,
              opinion_title: "夜間の騒音",
              opinion_content: "夜中の除雪車の音がつらい。",
              source_message_content: "夜中に何度も起こされる",
              ref_id: 3,
            },
          ],
        },
      ],
    });

    const report = await loadPlazaTopicReport(topic.id, closedAt);
    const publishedReportId = published.report?.id;

    expect(report).toEqual({
      status: "completed",
      responsesCount: 3,
      insufficient: true,
      content: {
        summary: {
          kind: "sections",
          overview: "全体像の文章。",
          agreements: "一致している点。",
          disagreements: "割れている点と理由。",
        },
        topics: [
          {
            name: "除雪の時間帯",
            descriptionMd: `朝の除雪を求める声 ([インタビュー#1](/report/${publishedReportId}), インタビュー#2, インタビュー#3)`,
            opinions: [
              {
                title: "通学前に除雪を",
                content: "朝の通学時間までに歩道を除雪してほしい。",
                refId: 1,
                reportId: publishedReportId,
              },
              {
                title: "夜間の騒音",
                content: "夜中の除雪車の音がつらい。",
                refId: 3,
                reportId: null,
              },
            ],
          },
        ],
      },
    });
    // admin のパスと、回答者の発言の原文は出さない
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain("/plaza-topics/");
    expect(serialized).not.toContain("転びそう");
    expect(serialized).not.toContain("起こされる");
  });

  it("別の議題の個別レポートには張らない", async () => {
    const other = await createTopic("別の議題", closedColumns());
    const otherResponse = await createTestTopicResponse(other.config.id, {
      completedAt: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
      report: { isPublicByUser: true, isPublicByAdmin: true },
    });

    const { topic, config } = await createTopic("引用先が別", closedColumns());
    await createResponses(config.id, 1);
    await createTestTopicReportVersion(topic.id, {
      status: "completed",
      summaryMd: SUMMARY_MD,
      sessionsCount: 1,
      topics: [
        {
          name: "論点",
          description_md: `説明 ([インタビュー#1](/plaza-topics/${topic.id}/responses/${otherResponse.session.id}))`,
        },
      ],
    });

    const report = await loadPlazaTopicReport(topic.id, closedAt);
    expect(report?.content?.topics[0]?.descriptionMd).toBe(
      "説明 (インタビュー#1)"
    );
  });
});

describe("getPlazaTopicReport", () => {
  it("オープン中の議題では、レポートを出さない（null）", async () => {
    const { topic } = await createTopic("オープン中", openTopicColumns());

    expect(
      await getPlazaTopicReport({
        id: topic.id,
        status: "open",
        closedAt: null,
      })
    ).toBeNull();
  });

  it("クローズ済みの議題では、レポートの欄を出す", async () => {
    const { topic } = await createTopic("クローズ済み", closedColumns());

    expect(
      await getPlazaTopicReport({
        id: topic.id,
        status: "closed",
        closedAt,
      })
    ).toMatchObject({ status: "no_responses" });
  });
});
