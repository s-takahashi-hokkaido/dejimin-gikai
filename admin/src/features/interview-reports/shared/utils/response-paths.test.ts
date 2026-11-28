import { describe, expect, it } from "vitest";
import {
  responseDetailPath,
  responseListPagePath,
  responseListPath,
} from "./response-paths";

const ID = "11111111-1111-1111-1111-111111111111";
const SESSION_ID = "22222222-2222-2222-2222-222222222222";

const BILL = { kind: "bill", id: ID } as const;
const TOPIC = { kind: "topic", id: ID } as const;

describe("responseListPath", () => {
  it("議案は、これまでどおり /bills/{id}/reports", () => {
    expect(responseListPath(BILL)).toBe(`/bills/${ID}/reports`);
  });

  it("議題は /plaza-topics/{id}/responses", () => {
    expect(responseListPath(TOPIC)).toBe(`/plaza-topics/${ID}/responses`);
  });
});

describe("responseListPagePath", () => {
  it("一覧のパスにページ番号を付ける", () => {
    expect(responseListPagePath(BILL, 2)).toBe(`/bills/${ID}/reports?page=2`);
    expect(responseListPagePath(TOPIC, 3)).toBe(
      `/plaza-topics/${ID}/responses?page=3`
    );
  });
});

describe("responseDetailPath", () => {
  it("一覧のパスの下に、セッションの ID を付ける", () => {
    expect(responseDetailPath(BILL, SESSION_ID)).toBe(
      `/bills/${ID}/reports/${SESSION_ID}`
    );
    expect(responseDetailPath(TOPIC, SESSION_ID)).toBe(
      `/plaza-topics/${ID}/responses/${SESSION_ID}`
    );
  });
});
