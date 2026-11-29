import { describe, expect, it } from "vitest";
import type { TopicStatus } from "../types/plaza-topic";
import type { TopicActor } from "./topic-permissions";
import {
  buildTopicWithdrawalRecords,
  canWithdrawTopics,
  normalizeTopicWithdrawalReason,
  TOPIC_WITHDRAWAL_REASON_MAX_LENGTH,
  validateTopicWithdrawal,
} from "./topic-withdrawal";

const LEGISLATOR: TopicActor = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  role: "legislator",
};
const CANDIDATE: TopicActor = {
  id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
  role: "candidate",
};
const OPERATOR: TopicActor = {
  id: "dddddddd-dddd-dddd-dddd-dddddddddddd",
  role: "admin",
};

function topicOf(status: TopicStatus, withdrawnAt: string | null = null) {
  return { status, withdrawnAt };
}

describe("normalizeTopicWithdrawalReason", () => {
  it("前後の空白を除き、改行コードを LF にそろえる", () => {
    expect(
      normalizeTopicWithdrawalReason("  個人名が\r\n含まれていた \n")
    ).toEqual({ ok: true, value: "個人名が\n含まれていた" });
  });

  it.each(["", "   ", "\n\t"])("理由は必須: %j", (reason) => {
    expect(normalizeTopicWithdrawalReason(reason)).toEqual({
      ok: false,
      error: "取り下げの理由を入力してください",
    });
  });

  it("上限の文字数ちょうどは通し、超えたら止める", () => {
    const max = "あ".repeat(TOPIC_WITHDRAWAL_REASON_MAX_LENGTH);
    expect(normalizeTopicWithdrawalReason(max)).toEqual({
      ok: true,
      value: max,
    });
    expect(normalizeTopicWithdrawalReason(`${max}あ`)).toEqual({
      ok: false,
      error: `取り下げの理由は${TOPIC_WITHDRAWAL_REASON_MAX_LENGTH}文字以内で入力してください`,
    });
  });

  it.each([
    undefined,
    null,
    123,
    ["理由"],
  ])("文字列でなければ止める: %j", (reason) => {
    expect(normalizeTopicWithdrawalReason(reason)).toEqual({
      ok: false,
      error: "入力の形式が正しくありません",
    });
  });
});

describe("canWithdrawTopics", () => {
  it("運営者だけが取り下げられる", () => {
    expect(canWithdrawTopics("admin")).toBe(true);
    expect(canWithdrawTopics("legislator")).toBe(false);
    expect(canWithdrawTopics("candidate")).toBe(false);
  });
});

describe("validateTopicWithdrawal", () => {
  it.each([
    "open",
    "closed",
  ] as const)("運営者は、公開した議題を取り下げられる: %s", (status) => {
    expect(validateTopicWithdrawal(OPERATOR, topicOf(status))).toBeNull();
  });

  it.each([
    "draft",
    "open",
    "closed",
  ] as const)("議員・出馬者は、自分の議題でも取り下げられない: %s", (status) => {
    for (const actor of [LEGISLATOR, CANDIDATE]) {
      expect(validateTopicWithdrawal(actor, topicOf(status))).toBe(
        "議題を取り下げられるのは運営者だけです"
      );
    }
  });

  it("下書きは取り下げの対象にしない", () => {
    expect(validateTopicWithdrawal(OPERATOR, topicOf("draft"))).toBe(
      "下書きは公開していないため、取り下げられません"
    );
  });

  it("取り下げた議題は、もう一度取り下げない（理由を書き換えない）", () => {
    expect(
      validateTopicWithdrawal(
        OPERATOR,
        topicOf("closed", "2026-11-20T00:00:00.000Z")
      )
    ).toBe("この議題はすでに取り下げています");
  });
});

describe("buildTopicWithdrawalRecords", () => {
  const at = new Date("2026-11-29T03:00:00.000Z");

  it("オープン中の議題は、取り下げた日時にクローズする（理由は withdrawn）", () => {
    expect(buildTopicWithdrawalRecords("理由", at).open).toEqual({
      status: "closed",
      closed_at: "2026-11-29T03:00:00.000Z",
      closed_reason: "withdrawn",
      withdrawn_at: "2026-11-29T03:00:00.000Z",
      withdrawn_reason: "理由",
    });
  });

  it("クローズ済みの議題は、クローズの日時と理由を変えずに取り下げる", () => {
    expect(buildTopicWithdrawalRecords("理由", at).closed).toEqual({
      withdrawn_at: "2026-11-29T03:00:00.000Z",
      withdrawn_reason: "理由",
    });
  });
});
