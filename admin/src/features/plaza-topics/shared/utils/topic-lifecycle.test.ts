import { describe, expect, it } from "vitest";
import type { TopicAuthor, TopicStatus } from "../types/plaza-topic";
import {
  buildTopicExpiredCloseRecord,
  buildTopicManualCloseRecord,
  buildTopicOpenRecord,
  canTransitionTopicStatus,
  computeTopicClosesAt,
  isTopicExpired,
  requiresTopicBody,
  TOPIC_AUTO_CLOSE_DAYS,
  type TopicOpenContext,
  validateTopicClose,
  validateTopicOpen,
} from "./topic-lifecycle";
import type { TopicActor } from "./topic-permissions";

const LEGISLATOR_A: TopicActor = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  role: "legislator",
};
const LEGISLATOR_B: TopicActor = {
  id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  role: "legislator",
};
const CANDIDATE_C: TopicActor = {
  id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
  role: "candidate",
};
const OPERATOR: TopicActor = {
  id: "dddddddd-dddd-dddd-dddd-dddddddddddd",
  role: "admin",
};

function topicOf(
  author: TopicActor | null,
  status: TopicStatus,
  bodyMd = "本文"
) {
  return { authorUserId: author?.id ?? null, status, bodyMd };
}

/** オープンできる状況（ほかにオープン中が無く、テーマと質問がある） */
const READY: TopicOpenContext = {
  hasOpenTopic: false,
  interviewConfig: { themesCount: 2, questionsCount: 3 },
};

describe("canTransitionTopicStatus", () => {
  it("下書き → オープン → クローズの順に進める", () => {
    expect(canTransitionTopicStatus("draft", "open")).toBe(true);
    expect(canTransitionTopicStatus("open", "closed")).toBe(true);
  });

  it.each([
    ["closed", "open"],
    ["closed", "draft"],
    ["open", "draft"],
  ] as const)("逆には戻れない（再オープンもしない）: %s → %s", (from, to) => {
    expect(canTransitionTopicStatus(from, to)).toBe(false);
  });

  it("オープンを飛ばしてクローズにできない", () => {
    expect(canTransitionTopicStatus("draft", "closed")).toBe(false);
  });

  it.each([
    "draft",
    "open",
    "closed",
  ] as const)("同じ状態への遷移は無い: %s", (status) => {
    expect(canTransitionTopicStatus(status, status)).toBe(false);
  });
});

describe("computeTopicClosesAt", () => {
  it("オープンから30日後を期限にする", () => {
    expect(TOPIC_AUTO_CLOSE_DAYS).toBe(30);
    expect(
      computeTopicClosesAt(new Date("2026-11-28T03:15:00.000Z")).toISOString()
    ).toBe("2026-12-28T03:15:00.000Z");
  });

  it("月末・年をまたいでも、ちょうど30日（720時間）後になる", () => {
    const openedAt = new Date("2027-02-10T15:00:00.000Z");
    const closesAt = computeTopicClosesAt(openedAt);
    expect(closesAt.toISOString()).toBe("2027-03-12T15:00:00.000Z");
    expect(closesAt.getTime() - openedAt.getTime()).toBe(720 * 60 * 60 * 1000);
  });
});

describe("requiresTopicBody", () => {
  it("下書きは本文が空でもよく、公開した議題は本文が要る", () => {
    expect(requiresTopicBody("draft")).toBe(false);
    expect(requiresTopicBody("open")).toBe(true);
    expect(requiresTopicBody("closed")).toBe(true);
  });
});

describe("validateTopicOpen", () => {
  it("作成者は、条件がそろった自分の下書きをオープンできる", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"), READY)
    ).toBeNull();
    expect(
      validateTopicOpen(CANDIDATE_C, topicOf(CANDIDATE_C, "draft"), READY)
    ).toBeNull();
  });

  it("オープン中の議題がすでにあれば、2つ目はオープンできない（1人1つ）", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"), {
        ...READY,
        hasOpenTopic: true,
      })
    ).toBe(
      "すでにオープン中の議題があります。クローズしてから次の議題をオープンしてください"
    );
  });

  it("インタビュー設定が無ければオープンできない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"), {
        ...READY,
        interviewConfig: null,
      })
    ).toBe("インタビュー設定のテーマを作ってからオープンしてください");
  });

  it("テーマが無ければオープンできない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"), {
        ...READY,
        interviewConfig: { themesCount: 0, questionsCount: 3 },
      })
    ).toBe("インタビュー設定のテーマを作ってからオープンしてください");
  });

  it("質問が無ければオープンできない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"), {
        ...READY,
        interviewConfig: { themesCount: 2, questionsCount: 0 },
      })
    ).toBe("インタビューの質問を作ってからオープンしてください");
  });

  it("本文が空（空白だけ）ならオープンできない", () => {
    expect(
      validateTopicOpen(
        LEGISLATOR_A,
        topicOf(LEGISLATOR_A, "draft", " \n　"),
        READY
      )
    ).toBe("本文を書いてからオープンしてください");
  });

  it("クローズした議題は再オープンできない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "closed"), READY)
    ).toBe("クローズした議題は再オープンできません");
  });

  it("オープン中の議題をもう一度オープンしない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_A, topicOf(LEGISLATOR_A, "open"), READY)
    ).toBe("この議題はすでにオープンしています");
  });

  it("ほかの人の議題はオープンできない", () => {
    expect(
      validateTopicOpen(LEGISLATOR_B, topicOf(LEGISLATOR_A, "draft"), READY)
    ).toBe("自分の議題だけオープンできます");
  });

  it("運営者はオープンできない（K3）", () => {
    expect(
      validateTopicOpen(OPERATOR, topicOf(LEGISLATOR_A, "draft"), READY)
    ).toBe("議題をオープンできるのは議員と出馬者だけです");
  });

  it("作成者不明の議題は誰もオープンできない", () => {
    expect(validateTopicOpen(LEGISLATOR_A, topicOf(null, "draft"), READY)).toBe(
      "自分の議題だけオープンできます"
    );
  });
});

describe("validateTopicClose", () => {
  it("作成者は、自分のオープン中の議題をクローズできる", () => {
    expect(
      validateTopicClose(LEGISLATOR_A, topicOf(LEGISLATOR_A, "open"))
    ).toBeNull();
  });

  it("出馬者が議員になっても、自分のオープン中の議題をクローズできる（K8）", () => {
    const elected: TopicActor = { ...CANDIDATE_C, role: "legislator" };
    expect(
      validateTopicClose(elected, topicOf(CANDIDATE_C, "open"))
    ).toBeNull();
  });

  it("下書きはクローズできない（オープンを飛ばさない）", () => {
    expect(
      validateTopicClose(LEGISLATOR_A, topicOf(LEGISLATOR_A, "draft"))
    ).toBe("オープン中の議題だけクローズできます");
  });

  it("クローズ済みの議題をもう一度クローズしない", () => {
    expect(
      validateTopicClose(LEGISLATOR_A, topicOf(LEGISLATOR_A, "closed"))
    ).toBe("この議題はすでにクローズしています");
  });

  it("ほかの人・運営者はクローズできない", () => {
    expect(
      validateTopicClose(LEGISLATOR_B, topicOf(LEGISLATOR_A, "open"))
    ).toBe("自分の議題だけクローズできます");
    expect(validateTopicClose(OPERATOR, topicOf(LEGISLATOR_A, "open"))).toBe(
      "議題をクローズできるのは議員と出馬者だけです"
    );
  });
});

describe("buildTopicOpenRecord", () => {
  const OPENED_AT = new Date("2026-11-28T03:15:00.000Z");

  function authorOf(overrides: Partial<TopicAuthor>): TopicAuthor {
    return {
      displayName: "札幌 太郎",
      role: "legislator",
      factionName: "未来会派",
      ...overrides,
    };
  }

  it("議員は、オープン日時・期限と、名前・ロール・会派名の写しを持つ（K7）", () => {
    expect(buildTopicOpenRecord(authorOf({}), OPENED_AT)).toEqual({
      ok: true,
      value: {
        status: "open",
        opened_at: "2026-11-28T03:15:00.000Z",
        closes_at: "2026-12-28T03:15:00.000Z",
        author_display_name: "札幌 太郎",
        author_role: "legislator",
        author_faction_name: "未来会派",
      },
    });
  });

  it("出馬者は会派を写さない", () => {
    const result = buildTopicOpenRecord(
      authorOf({ role: "candidate", factionName: null }),
      OPENED_AT
    );
    expect(result).toMatchObject({
      ok: true,
      value: { author_role: "candidate", author_faction_name: null },
    });
  });

  it("出馬者に会派の値が来ても写さない（DB の規則にそろえる）", () => {
    const result = buildTopicOpenRecord(
      authorOf({ role: "candidate", factionName: "未来会派" }),
      OPENED_AT
    );
    expect(result).toMatchObject({
      ok: true,
      value: { author_faction_name: null },
    });
  });

  it("表示名の前後の空白を除いて写す", () => {
    const result = buildTopicOpenRecord(
      authorOf({ displayName: "  札幌 太郎 " }),
      OPENED_AT
    );
    expect(result).toMatchObject({
      ok: true,
      value: { author_display_name: "札幌 太郎" },
    });
  });

  it("会派の無い議員は、オープンできない", () => {
    expect(
      buildTopicOpenRecord(authorOf({ factionName: null }), OPENED_AT)
    ).toEqual({
      ok: false,
      error:
        "会派が登録されていないため、オープンできません。運営者に会派の登録を依頼してください",
    });
  });

  it("プロフィールが無い・表示名が空なら、オープンできない", () => {
    expect(buildTopicOpenRecord(null, OPENED_AT)).toEqual({
      ok: false,
      error: "作成者のプロフィールが見つかりません",
    });
    expect(
      buildTopicOpenRecord(authorOf({ displayName: " " }), OPENED_AT)
    ).toEqual({ ok: false, error: "作成者のプロフィールが見つかりません" });
  });

  it("議員・出馬者でなければ、オープンできない", () => {
    expect(
      buildTopicOpenRecord(authorOf({ role: "admin" }), OPENED_AT)
    ).toEqual({
      ok: false,
      error: "議題をオープンできるのは議員と出馬者だけです",
    });
    expect(buildTopicOpenRecord(authorOf({ role: null }), OPENED_AT)).toEqual({
      ok: false,
      error: "議題をオープンできるのは議員と出馬者だけです",
    });
  });
});

describe("buildTopicManualCloseRecord", () => {
  it("作成者のクローズとして、クローズ日時と理由を持つ", () => {
    expect(
      buildTopicManualCloseRecord(new Date("2026-12-01T00:00:00.000Z"))
    ).toEqual({
      status: "closed",
      closed_at: "2026-12-01T00:00:00.000Z",
      closed_reason: "manual",
    });
  });
});

describe("isTopicExpired", () => {
  const openedAt = new Date("2026-11-01T05:00:00.000Z");
  const closesAt = computeTopicClosesAt(openedAt);
  const open = { status: "open", closesAt: closesAt.toISOString() };

  it("オープンから30日たったら期限切れ（期限ちょうどを含む）", () => {
    expect(isTopicExpired(open, closesAt)).toBe(true);
    expect(isTopicExpired(open, new Date(closesAt.getTime() + 1))).toBe(true);
  });

  it("期限の前は期限切れではない", () => {
    expect(isTopicExpired(open, new Date(closesAt.getTime() - 1))).toBe(false);
    expect(
      isTopicExpired(
        open,
        new Date(openedAt.getTime() + 29 * 24 * 60 * 60 * 1000)
      )
    ).toBe(false);
  });

  it.each([
    "draft",
    "closed",
  ])("%s の議題は、期限を過ぎていても対象にしない", (status) => {
    expect(
      isTopicExpired(
        { status, closesAt: closesAt.toISOString() },
        new Date(closesAt.getTime() + 1)
      )
    ).toBe(false);
  });

  it("期限の無い議題は対象にしない", () => {
    expect(isTopicExpired({ status: "open", closesAt: null }, closesAt)).toBe(
      false
    );
  });
});

describe("buildTopicExpiredCloseRecord", () => {
  it("期限切れのクローズとして、実際にクローズした時刻と理由を持つ", () => {
    expect(
      buildTopicExpiredCloseRecord(new Date("2026-12-02T19:00:00.000Z"))
    ).toEqual({
      status: "closed",
      closed_at: "2026-12-02T19:00:00.000Z",
      closed_reason: "expired",
    });
  });
});
