import { describe, expect, it } from "vitest";
import {
  parseAnalysisPhaseRequest,
  parseAnalysisSubject,
  readVersionId,
} from "./parse-analysis-request";

const BILL_ID = "11111111-1111-1111-1111-111111111111";
const TOPIC_ID = "22222222-2222-2222-2222-222222222222";
const VERSION_ID = "33333333-3333-3333-3333-333333333333";

describe("parseAnalysisSubject", () => {
  it.each([
    ["bill", BILL_ID],
    ["topic", TOPIC_ID],
  ] as const)("subject で %s を受け取る", (kind, id) => {
    expect(parseAnalysisSubject({ subject: { kind, id } })).toEqual({
      kind,
      id,
    });
  });

  it("旧形式の billId は議案として読む", () => {
    expect(parseAnalysisSubject({ billId: BILL_ID })).toEqual({
      kind: "bill",
      id: BILL_ID,
    });
  });

  it("subject があれば billId より優先する", () => {
    expect(
      parseAnalysisSubject({
        subject: { kind: "topic", id: TOPIC_ID },
        billId: BILL_ID,
      })
    ).toEqual({ kind: "topic", id: TOPIC_ID });
  });

  it.each([
    null,
    "bill",
    {},
    { subject: { kind: "session", id: TOPIC_ID } },
    { subject: { kind: "topic", id: "not-a-uuid" } },
    { subject: "topic" },
    { billId: "" },
    { billId: 1 },
    // 壊れた subject のときに、billId へ黙って戻らない
    { subject: { kind: "topic" }, billId: BILL_ID },
  ])("形が違えば null: %j", (body) => {
    expect(parseAnalysisSubject(body)).toBeNull();
  });
});

describe("parseAnalysisPhaseRequest", () => {
  it("versionId と subject を読む", () => {
    expect(
      parseAnalysisPhaseRequest({
        versionId: VERSION_ID,
        subject: { kind: "topic", id: TOPIC_ID },
      })
    ).toEqual({
      versionId: VERSION_ID,
      subject: { kind: "topic", id: TOPIC_ID },
    });
  });

  it("旧形式（versionId と billId）も読む", () => {
    expect(
      parseAnalysisPhaseRequest({ versionId: VERSION_ID, billId: BILL_ID })
    ).toEqual({
      versionId: VERSION_ID,
      subject: { kind: "bill", id: BILL_ID },
    });
  });

  it.each([
    { subject: { kind: "topic", id: TOPIC_ID } },
    { versionId: "", subject: { kind: "topic", id: TOPIC_ID } },
    { versionId: VERSION_ID },
    { versionId: VERSION_ID, subject: { kind: "topic", id: "x" } },
  ])("どちらかが欠ければ null: %j", (body) => {
    expect(parseAnalysisPhaseRequest(body)).toBeNull();
  });
});

describe("readVersionId", () => {
  it("対象が壊れていても versionId は読める（失敗の記録に使う）", () => {
    expect(readVersionId({ versionId: VERSION_ID, subject: "x" })).toBe(
      VERSION_ID
    );
  });

  it.each([
    null,
    {},
    { versionId: 1 },
    { versionId: "" },
  ])("無ければ null: %j", (body) => {
    expect(readVersionId(body)).toBeNull();
  });
});
