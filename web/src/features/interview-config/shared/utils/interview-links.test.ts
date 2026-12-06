import { describe, expect, it } from "vitest";

import {
  getBillDetailLink,
  getInterviewChatLink,
  getInterviewChatLogLink,
  getInterviewDisclosureLink,
  getInterviewLPLink,
  getInterviewReportCompleteLink,
  getPublicReportLink,
  getSubjectDetailLink,
  getSubjectInterviewChatLink,
  getSubjectInterviewDisclosureLink,
  getSubjectInterviewLPLink,
} from "./interview-links";

describe("getBillDetailLink", () => {
  it("returns bill detail path without preview token", () => {
    expect(getBillDetailLink("bill-123")).toBe("/bills/bill-123");
  });

  it("returns preview path with token when provided", () => {
    expect(getBillDetailLink("bill-123", "tok-abc")).toBe(
      "/preview/bills/bill-123?token=tok-abc"
    );
  });
});

describe("getInterviewLPLink", () => {
  it("returns interview LP path without preview token", () => {
    expect(getInterviewLPLink("bill-123")).toBe("/bills/bill-123/interview");
  });

  it("returns preview interview LP path with token", () => {
    expect(getInterviewLPLink("bill-123", "tok-abc")).toBe(
      "/preview/bills/bill-123/interview?token=tok-abc"
    );
  });
});

describe("getInterviewChatLink", () => {
  it("returns interview chat path without preview token", () => {
    expect(getInterviewChatLink("bill-123")).toBe(
      "/bills/bill-123/interview/chat"
    );
  });

  it("returns preview interview chat path with token", () => {
    expect(getInterviewChatLink("bill-123", "tok-abc")).toBe(
      "/preview/bills/bill-123/interview/chat?token=tok-abc"
    );
  });
});

describe("getInterviewReportCompleteLink", () => {
  it("returns report complete path", () => {
    expect(getInterviewReportCompleteLink("report-456")).toBe(
      "/report/report-456/complete"
    );
  });
});

describe("getPublicReportLink", () => {
  it("returns public report path", () => {
    expect(getPublicReportLink("report-456")).toBe("/report/report-456");
  });
});

describe("getInterviewChatLogLink", () => {
  it("returns chat log path", () => {
    expect(getInterviewChatLogLink("report-456")).toBe(
      "/report/report-456/chat-log"
    );
  });
});

describe("インタビューの対象からのリンク", () => {
  const bill = { kind: "bill", id: "bill-123" } as const;
  const topic = { kind: "topic", id: "topic-456" } as const;

  it("議案は、これまでの議案のリンクと同じ", () => {
    for (const token of [undefined, "tok-abc"]) {
      expect(getSubjectDetailLink(bill, token)).toBe(
        getBillDetailLink("bill-123", token)
      );
      expect(getSubjectInterviewLPLink(bill, token)).toBe(
        getInterviewLPLink("bill-123", token)
      );
      expect(getSubjectInterviewChatLink(bill, token)).toBe(
        getInterviewChatLink("bill-123", token)
      );
      expect(getSubjectInterviewDisclosureLink(bill, token)).toBe(
        getInterviewDisclosureLink("bill-123", token)
      );
    }
  });

  it("議題は広場のパス（プレビューのトークンは使わない）", () => {
    for (const token of [undefined, "tok-abc"]) {
      expect(getSubjectDetailLink(topic, token)).toBe("/plaza/topic-456");
      expect(getSubjectInterviewLPLink(topic, token)).toBe(
        "/plaza/topic-456/interview"
      );
      expect(getSubjectInterviewChatLink(topic, token)).toBe(
        "/plaza/topic-456/interview/chat"
      );
      expect(getSubjectInterviewDisclosureLink(topic, token)).toBe(
        "/plaza/topic-456/interview/disclosure"
      );
    }
  });
});
