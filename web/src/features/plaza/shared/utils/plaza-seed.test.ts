import { describe, expect, it } from "vitest";
import {
  createPlazaSeed,
  PLAZA_SEED_CLOCK_SKEW_MS,
  PLAZA_SEED_MAX_AGE_MS,
  parsePlazaSeed,
  resolvePlazaSeed,
} from "./plaza-seed";

const NOW = new Date("2026-11-28T12:00:00.000Z");
const NONCE = "0123456789abcdef";
const OTHER_NONCE = "fedcba9876543210";

function seedAt(offsetMs: number, nonce = NONCE) {
  return createPlazaSeed(new Date(NOW.getTime() + offsetMs), nonce).value;
}

describe("createPlazaSeed", () => {
  it("発行時刻の36進数と乱数をハイフンでつなぐ", () => {
    const seed = createPlazaSeed(NOW, NONCE);

    expect(seed.value).toBe(`${NOW.getTime().toString(36)}-${NONCE}`);
    expect(seed.issuedAt.getTime()).toBe(NOW.getTime());
  });

  it("乱数の形が違えば作らない", () => {
    expect(() => createPlazaSeed(NOW, "0123")).toThrow(RangeError);
    expect(() => createPlazaSeed(NOW, "0123456789ABCDEF")).toThrow(RangeError);
    expect(() => createPlazaSeed(NOW, "0123456789abcdeg")).toThrow(RangeError);
  });

  it("不正な日時からは作らない", () => {
    expect(() => createPlazaSeed(new Date(Number.NaN), NONCE)).toThrow(
      RangeError
    );
  });
});

describe("parsePlazaSeed", () => {
  it("発行したばかりの seed を読める", () => {
    const value = seedAt(0);

    expect(parsePlazaSeed(value, NOW)).toEqual({
      value,
      issuedAt: NOW,
    });
  });

  it("有効期間の間は読める", () => {
    expect(parsePlazaSeed(seedAt(-PLAZA_SEED_MAX_AGE_MS), NOW)).not.toBeNull();
  });

  it("有効期間を過ぎた seed は読まない", () => {
    expect(parsePlazaSeed(seedAt(-PLAZA_SEED_MAX_AGE_MS - 1), NOW)).toBeNull();
  });

  it("時計のずれの範囲なら、発行時刻が少し先でも読める", () => {
    expect(
      parsePlazaSeed(seedAt(PLAZA_SEED_CLOCK_SKEW_MS), NOW)
    ).not.toBeNull();
  });

  it("発行時刻が先すぎる seed は読まない", () => {
    expect(
      parsePlazaSeed(seedAt(PLAZA_SEED_CLOCK_SKEW_MS + 1), NOW)
    ).toBeNull();
  });

  it.each([
    ["空文字", ""],
    ["区切りが無い", `${NOW.getTime().toString(36)}${NONCE}`],
    ["乱数が短い", `${NOW.getTime().toString(36)}-0123`],
    ["乱数が大文字", `${NOW.getTime().toString(36)}-0123456789ABCDEF`],
    ["時刻が36進数でない", `mhx!-${NONCE}`],
    ["時刻が長すぎる", `zzzzzzzzzzzz-${NONCE}`],
    ["前後に余計な文字", ` ${seedAt(0)}`],
    ["SQL のような文字列", `1'; drop table x;--`],
  ])("形が違う値（%s）は読まない", (_label, value) => {
    expect(parsePlazaSeed(value, NOW)).toBeNull();
  });

  it("時刻の先頭に 0 を足した別表記は読まない", () => {
    expect(parsePlazaSeed(`0${seedAt(0)}`, NOW)).toBeNull();
  });

  it("未指定なら null", () => {
    expect(parsePlazaSeed(undefined, NOW)).toBeNull();
  });

  it("複数指定されたら先頭を使う", () => {
    const first = seedAt(0);
    const second = seedAt(0, OTHER_NONCE);

    expect(parsePlazaSeed([first, second], NOW)?.value).toBe(first);
  });
});

describe("resolvePlazaSeed", () => {
  it("使える seed はそのまま使い、発行しない", () => {
    const value = seedAt(-60_000);
    const createNonce = () => {
      throw new Error("発行しないはず");
    };

    const resolved = resolvePlazaSeed(value, NOW, createNonce);

    expect(resolved.issued).toBe(false);
    expect(resolved.seed.value).toBe(value);
  });

  it("seed が無ければ、今の時刻で新しく発行する", () => {
    const resolved = resolvePlazaSeed(undefined, NOW, () => OTHER_NONCE);

    expect(resolved).toEqual({
      seed: createPlazaSeed(NOW, OTHER_NONCE),
      issued: true,
    });
  });

  it("不正な seed は新しい seed に置き換える", () => {
    const resolved = resolvePlazaSeed("invalid", NOW, () => OTHER_NONCE);

    expect(resolved.issued).toBe(true);
    expect(resolved.seed.value).toBe(seedAt(0, OTHER_NONCE));
  });

  it("有効期間を過ぎた seed は新しい seed に置き換える", () => {
    const expired = seedAt(-PLAZA_SEED_MAX_AGE_MS - 1);

    const resolved = resolvePlazaSeed(expired, NOW, () => OTHER_NONCE);

    expect(resolved.issued).toBe(true);
    expect(resolved.seed.issuedAt).toEqual(NOW);
  });
});
