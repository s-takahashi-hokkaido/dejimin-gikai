import { TOPIC_SUMMARY_HEADINGS } from "@dejimin-gikai/shared/topic-report";
import { describe, expect, it } from "vitest";
import {
  buildPlazaTopicReport,
  collectReportSessionIds,
  extractReportReferenceSessionIds,
  plazaTopicInsufficientNotice,
  plazaTopicReportHref,
  plazaTopicReportStatus,
  plazaTopicResponsesBadge,
  type ReportTopicRow,
  type ReportVersionRow,
  readReportSessionsCount,
  rewriteReportReferences,
  toPlazaReportOpinions,
  toPlazaReportSummary,
} from "./build-plaza-topic-report";

const TOPIC_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPORT_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

/** admin の validateAndReplaceReferences が書く引用リンク */
const adminLink = (refId: number, sessionId: string) =>
  `[インタビュー#${refId}](/plaza-topics/${TOPIC_ID}/responses/${sessionId})`;

const SUMMARY_MD = [
  "全体像の文章。",
  `## ${TOPIC_SUMMARY_HEADINGS.agreements}`,
  "一致している点。",
  `## ${TOPIC_SUMMARY_HEADINGS.disagreements}`,
  "割れている点と理由。",
].join("\n\n");

describe("plazaTopicReportStatus", () => {
  it("クローズ前は出さない（null）", () => {
    expect(plazaTopicReportStatus({ kind: "not_closed" })).toBeNull();
  });

  it.each([
    [{ kind: "no_responses" } as const, "no_responses"],
    [{ kind: "in_progress" } as const, "in_progress"],
    [{ kind: "failed", attempts: 3 } as const, "failed"],
    [{ kind: "completed", versionId: "v1" } as const, "completed"],
  ])("%o は %s", (state, expected) => {
    expect(plazaTopicReportStatus(state)).toBe(expected);
  });
});

describe("plazaTopicResponsesBadge", () => {
  it("9件は回答数不足、10件は出さない（境界）", () => {
    expect(plazaTopicResponsesBadge("completed", 9)).toBe("insufficient");
    expect(plazaTopicResponsesBadge("completed", 10)).toBeNull();
  });

  it.each([1, 5, 9])("%i 件は回答数不足（作成中でも）", (count) => {
    expect(plazaTopicResponsesBadge("in_progress", count)).toBe("insufficient");
  });

  it.each([10, 11, 200])("%i 件は出さない", (count) => {
    expect(plazaTopicResponsesBadge("completed", count)).toBeNull();
  });

  it("回答なしは「回答なし」", () => {
    expect(plazaTopicResponsesBadge("no_responses", 0)).toBe("no_responses");
  });

  it("0件なら、状態によらず「回答なし」", () => {
    expect(plazaTopicResponsesBadge("in_progress", 0)).toBe("no_responses");
  });
});

describe("plazaTopicInsufficientNotice", () => {
  it("機能設計 §4-7 の文面に件数を入れる", () => {
    expect(plazaTopicInsufficientNotice(3)).toBe(
      "回答が3件のため、傾向として読むには不十分です。"
    );
  });
});

describe("readReportSessionsCount", () => {
  it.each([0, 1, 10])("%i を読む", (value) => {
    expect(readReportSessionsCount(value)).toBe(value);
  });

  it.each([
    null,
    undefined,
    "10",
    1.5,
    -1,
    Number.NaN,
    {},
  ])("%o は読めない（null）", (value) => {
    expect(readReportSessionsCount(value)).toBeNull();
  });
});

describe("plazaTopicReportHref", () => {
  it("議題詳細のレポートの位置", () => {
    expect(plazaTopicReportHref(TOPIC_ID)).toBe(`/plaza/${TOPIC_ID}#report`);
  });
});

describe("extractReportReferenceSessionIds", () => {
  it("引用リンクのセッションの ID を、重複を除いて現れた順に返す", () => {
    const markdown = `意見A (${adminLink(1, SESSION_A)}, ${adminLink(2, SESSION_B)})。意見B (${adminLink(1, SESSION_A)})`;
    expect(extractReportReferenceSessionIds(markdown)).toEqual([
      SESSION_A,
      SESSION_B,
    ]);
  });

  it("ほかのリンクは拾わない", () => {
    expect(
      extractReportReferenceSessionIds(
        "[外部](https://example.com/plaza-topics/x/responses/y) [議案](/bills/1/reports/2)"
      )
    ).toEqual([]);
  });
});

describe("rewriteReportReferences", () => {
  const publicReportIds = new Map([[SESSION_A, REPORT_A]]);

  it("個別レポートを公開している回答は、公開ページへ張り替える", () => {
    expect(
      rewriteReportReferences(
        `意見 (${adminLink(1, SESSION_A)})`,
        publicReportIds
      )
    ).toBe(`意見 ([インタビュー#1](/report/${REPORT_A}))`);
  });

  it("公開していない回答は、リンクを外して番号だけを残す", () => {
    expect(
      rewriteReportReferences(
        `意見 (${adminLink(1, SESSION_A)}, ${adminLink(2, SESSION_B)})`,
        publicReportIds
      )
    ).toBe(`意見 ([インタビュー#1](/report/${REPORT_A}), インタビュー#2)`);
  });

  it("admin のパス（/plaza-topics/）を残さない", () => {
    const rewritten = rewriteReportReferences(
      `${adminLink(1, SESSION_A)} ${adminLink(2, SESSION_B)}`,
      new Map()
    );
    expect(rewritten).not.toContain("/plaza-topics/");
    expect(rewritten).toBe("インタビュー#1 インタビュー#2");
  });

  it("引用でないリンクは変えない", () => {
    const markdown = "[参考](https://example.com) と **強調**";
    expect(rewriteReportReferences(markdown, publicReportIds)).toBe(markdown);
  });
});

describe("toPlazaReportOpinions", () => {
  it("要約した意見だけを出し、回答者の発言の原文は出さない", () => {
    const opinions = toPlazaReportOpinions(
      [
        {
          session_id: SESSION_A,
          opinion_title: "除雪の時間帯",
          opinion_content: "朝の通学時間までに歩道を除雪してほしい。",
          source_message_content: "うちの子が毎朝転びそうになっていて……",
          ref_id: 1,
        },
      ],
      new Map([[SESSION_A, REPORT_A]])
    );

    expect(opinions).toEqual([
      {
        title: "除雪の時間帯",
        content: "朝の通学時間までに歩道を除雪してほしい。",
        refId: 1,
        reportId: REPORT_A,
      },
    ]);
    expect(JSON.stringify(opinions)).not.toContain("転びそう");
  });

  it("公開していない回答の意見は、リンクを付けない", () => {
    expect(
      toPlazaReportOpinions(
        [
          {
            session_id: SESSION_B,
            opinion_title: "題",
            opinion_content: "中身",
            ref_id: null,
          },
        ],
        new Map([[SESSION_A, REPORT_A]])
      )
    ).toEqual([{ title: "題", content: "中身", refId: null, reportId: null }]);
  });

  it("配列でない・題か中身が無い行は捨てる", () => {
    expect(toPlazaReportOpinions(null, new Map())).toEqual([]);
    expect(toPlazaReportOpinions({ opinion_title: "x" }, new Map())).toEqual(
      []
    );
    expect(
      toPlazaReportOpinions(
        [
          null,
          "文字列",
          { opinion_title: "題だけ" },
          { opinion_title: " ", opinion_content: "中身" },
          { opinion_title: "題", opinion_content: "中身", ref_id: "1" },
        ],
        new Map()
      )
    ).toEqual([{ title: "題", content: "中身", refId: null, reportId: null }]);
  });
});

describe("collectReportSessionIds", () => {
  it("引用リンクと代表的な意見のセッションの ID を、重複なく集める", () => {
    const topics: ReportTopicRow[] = [
      {
        name: "論点1",
        description_md: `説明 (${adminLink(1, SESSION_A)})`,
        representative_opinions: [
          {
            session_id: SESSION_B,
            opinion_title: "題",
            opinion_content: "中身",
          },
        ],
      },
      {
        name: "論点2",
        description_md: `説明 (${adminLink(1, SESSION_A)})`,
        representative_opinions: [],
      },
    ];
    expect(collectReportSessionIds(topics)).toEqual([SESSION_A, SESSION_B]);
  });
});

describe("collectReportSessionIds（UUID でない ID）", () => {
  it("UUID の形でない ID は除く（DB で絞るときにエラーにしない）", () => {
    expect(
      collectReportSessionIds([
        {
          name: "論点",
          description_md: `説明 ([インタビュー#1](/plaza-topics/x/responses/abc)) (${adminLink(2, SESSION_A)})`,
          representative_opinions: [
            {
              session_id: "not-a-uuid",
              opinion_title: "題",
              opinion_content: "中身",
            },
          ],
        },
      ])
    ).toEqual([SESSION_A]);
  });
});

describe("toPlazaReportSummary", () => {
  it("2節に分けられれば、全体像と2節にする", () => {
    expect(toPlazaReportSummary(SUMMARY_MD)).toEqual({
      kind: "sections",
      overview: "全体像の文章。",
      agreements: "一致している点。",
      disagreements: "割れている点と理由。",
    });
  });

  it("分けられない形なら、そのまま出す", () => {
    expect(toPlazaReportSummary("全体サマリだけ。\n")).toEqual({
      kind: "whole",
      markdown: "全体サマリだけ。",
    });
  });

  it.each([null, "", "  \n"])("%j なら出さない（null）", (summaryMd) => {
    expect(toPlazaReportSummary(summaryMd)).toBeNull();
  });
});

describe("buildPlazaTopicReport", () => {
  const completedVersion = (
    sessionsCount: unknown,
    overrides: Partial<ReportVersionRow> = {}
  ): ReportVersionRow => ({
    id: "v2",
    status: "completed",
    summary_md: SUMMARY_MD,
    sessions_count: sessionsCount,
    ...overrides,
  });
  const failedVersion: ReportVersionRow = {
    id: "v1",
    status: "failed",
    summary_md: null,
    sessions_count: null,
  };
  const topics: ReportTopicRow[] = [
    {
      name: "除雪",
      description_md: `説明 (${adminLink(1, SESSION_A)}, ${adminLink(2, SESSION_B)})`,
      representative_opinions: [
        {
          session_id: SESSION_A,
          opinion_title: "題",
          opinion_content: "中身",
          source_message_content: "原文",
          ref_id: 1,
        },
      ],
    },
  ];
  const build = (
    overrides: Partial<Parameters<typeof buildPlazaTopicReport>[0]>
  ) =>
    buildPlazaTopicReport({
      topicStatus: "closed",
      versions: [],
      completedResponsesCount: 0,
      completedTopics: [],
      publicReportIds: new Map(),
      ...overrides,
    });

  it("クローズしていない議題では、完了した版があっても出さない（null）", () => {
    expect(
      build({
        topicStatus: "open",
        versions: [completedVersion(12)],
        completedTopics: topics,
      })
    ).toBeNull();
  });

  it("9件の完了したレポートは、回答数不足（帯を出す）", () => {
    const report = build({
      versions: [completedVersion(9)],
      completedTopics: topics,
    });
    expect(report?.status).toBe("completed");
    expect(report?.responsesCount).toBe(9);
    expect(report?.insufficient).toBe(true);
  });

  it("10件の完了したレポートは、回答数不足ではない（帯を出さない）", () => {
    const report = build({
      versions: [completedVersion(10)],
      completedTopics: topics,
    });
    expect(report?.responsesCount).toBe(10);
    expect(report?.insufficient).toBe(false);
  });

  it("完了したレポートの回答数は、レポートが材料にした数（数え直した数ではない）", () => {
    expect(
      build({
        versions: [completedVersion(12)],
        completedResponsesCount: 3,
      })?.responsesCount
    ).toBe(12);
  });

  it("材料にした数が読めない古い版は、クローズ時点で完了した回答の数を使う", () => {
    expect(
      build({
        versions: [completedVersion(null)],
        completedResponsesCount: 4,
      })?.responsesCount
    ).toBe(4);
  });

  it("完了したレポートの中身は、2節に分けた全体サマリと、引用を張り替えた論点", () => {
    const report = build({
      versions: [completedVersion(12), failedVersion],
      completedTopics: topics,
      publicReportIds: new Map([[SESSION_A, REPORT_A]]),
    });
    expect(report?.content).toEqual({
      summary: {
        kind: "sections",
        overview: "全体像の文章。",
        agreements: "一致している点。",
        disagreements: "割れている点と理由。",
      },
      topics: [
        {
          name: "除雪",
          descriptionMd: `説明 ([インタビュー#1](/report/${REPORT_A}), インタビュー#2)`,
          opinions: [
            { title: "題", content: "中身", refId: 1, reportId: REPORT_A },
          ],
        },
      ],
    });
  });

  it("回答0件は「回答なし」。中身は無い", () => {
    expect(build({})).toEqual({
      status: "no_responses",
      responsesCount: 0,
      insufficient: false,
      content: null,
    });
  });

  it("作成中は、件数だけを出して中身は出さない", () => {
    expect(
      build({
        versions: [
          {
            id: "v1",
            status: "running",
            summary_md: null,
            sessions_count: null,
          },
        ],
        completedResponsesCount: 5,
        completedTopics: topics,
      })
    ).toEqual({
      status: "in_progress",
      responsesCount: 5,
      insufficient: true,
      content: null,
    });
  });

  it("作成が始まる前（バージョンが無く、回答がある）も作成中", () => {
    expect(build({ completedResponsesCount: 12 })?.status).toBe("in_progress");
  });

  it("失敗した版しか無いときは、失敗した版の中身を出さない", () => {
    const report = build({
      versions: [{ ...failedVersion, summary_md: "途中まで書いた全体サマリ" }],
      completedResponsesCount: 12,
    });
    expect(report).toEqual({
      status: "failed",
      responsesCount: 12,
      insufficient: false,
      content: null,
    });
  });
});
