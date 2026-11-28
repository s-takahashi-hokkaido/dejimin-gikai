import { describe, expect, it } from "vitest";
import {
  resolveRequestSubject,
  subjectRequestFields,
  subjectUsageMetadata,
} from "./interview-subject-request";

const ID = "11111111-1111-1111-1111-111111111111";
const OTHER_ID = "22222222-2222-2222-2222-222222222222";

describe("subjectRequestFields", () => {
  it("議案は subject と、これまでの billId を送る", () => {
    expect(subjectRequestFields({ kind: "bill", id: ID })).toEqual({
      subject: { kind: "bill", id: ID },
      billId: ID,
    });
  });

  it("議題は subject だけを送る", () => {
    expect(subjectRequestFields({ kind: "topic", id: ID })).toEqual({
      subject: { kind: "topic", id: ID },
    });
  });

  it("送った内容をサーバーで読むと、同じ対象になる", () => {
    for (const kind of ["bill", "topic"] as const) {
      const body = JSON.parse(
        JSON.stringify({
          messages: [],
          ...subjectRequestFields({ kind, id: ID }),
        })
      );
      expect(resolveRequestSubject(body)).toEqual({ kind, id: ID });
    }
  });
});

describe("resolveRequestSubject", () => {
  it("subject を読む", () => {
    expect(
      resolveRequestSubject({ subject: { kind: "topic", id: ID } })
    ).toEqual({ kind: "topic", id: ID });
  });

  it("subject が無ければ、billId を議案として読む（P4 より前の画面から）", () => {
    expect(resolveRequestSubject({ billId: ID })).toEqual({
      kind: "bill",
      id: ID,
    });
  });

  it("subject があれば billId は見ない", () => {
    expect(
      resolveRequestSubject({
        subject: { kind: "topic", id: ID },
        billId: OTHER_ID,
      })
    ).toEqual({ kind: "topic", id: ID });
  });

  it("subject の形が違えば、billId があっても null", () => {
    expect(
      resolveRequestSubject({ subject: { kind: "x", id: ID }, billId: ID })
    ).toBeNull();
  });

  it.each([
    null,
    undefined,
    "string",
    {},
    { billId: "" },
    { billId: "not-a-uuid" },
    { billId: 1 },
    { subject: null },
    { subject: { kind: "bill", id: "not-a-uuid" } },
  ])("読めなければ null: %j", (body) => {
    expect(resolveRequestSubject(body)).toBeNull();
  });
});

describe("subjectUsageMetadata", () => {
  it("議案は billId", () => {
    expect(subjectUsageMetadata({ kind: "bill", id: ID })).toEqual({
      billId: ID,
    });
  });

  it("議題は interviewTopicId", () => {
    expect(subjectUsageMetadata({ kind: "topic", id: ID })).toEqual({
      interviewTopicId: ID,
    });
  });
});
