import { describe, expect, it } from "vitest";
import { isConfigOfSubject } from "./is-config-of-subject";

const BILL_ID = "11111111-1111-1111-1111-111111111111";
const TOPIC_ID = "22222222-2222-2222-2222-222222222222";
const OTHER_ID = "33333333-3333-3333-3333-333333333333";

const BILL_CONFIG = { bill_id: BILL_ID, interview_topic_id: null };
const TOPIC_CONFIG = { bill_id: null, interview_topic_id: TOPIC_ID };

describe("isConfigOfSubject", () => {
  it("議案の設定は、その議案のもの", () => {
    expect(isConfigOfSubject(BILL_CONFIG, { kind: "bill", id: BILL_ID })).toBe(
      true
    );
  });

  it("議題の設定は、その議題のもの", () => {
    expect(
      isConfigOfSubject(TOPIC_CONFIG, { kind: "topic", id: TOPIC_ID })
    ).toBe(true);
  });

  it("ほかの議案・議題の設定ではない", () => {
    expect(isConfigOfSubject(BILL_CONFIG, { kind: "bill", id: OTHER_ID })).toBe(
      false
    );
    expect(
      isConfigOfSubject(TOPIC_CONFIG, { kind: "topic", id: OTHER_ID })
    ).toBe(false);
  });

  it("議題の設定は、議案の URL からは開けない（ID が同じでも種類で分ける）", () => {
    expect(
      isConfigOfSubject(TOPIC_CONFIG, { kind: "bill", id: TOPIC_ID })
    ).toBe(false);
    expect(isConfigOfSubject(BILL_CONFIG, { kind: "topic", id: BILL_ID })).toBe(
      false
    );
  });
});
