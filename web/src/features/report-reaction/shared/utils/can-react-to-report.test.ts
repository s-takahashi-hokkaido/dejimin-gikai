import { describe, expect, it } from "vitest";
import { canReactToReport } from "./can-react-to-report";

const published = {
  found: true,
  isPublicByUser: true,
  isPublicByAdmin: true,
  plazaEnabled: true,
};
const closedTopic = { status: "closed", withdrawnAt: null };

describe("canReactToReport", () => {
  it("見つからないレポートにはできない", () => {
    expect(canReactToReport({ ...published, found: false, topic: null })).toBe(
      false
    );
  });

  it("議案のレポートは、本人と運営者の公開がそろえばできる（これまでどおり）", () => {
    expect(canReactToReport({ ...published, topic: null })).toBe(true);
    expect(
      canReactToReport({ ...published, isPublicByUser: false, topic: null })
    ).toBe(false);
    expect(
      canReactToReport({ ...published, isPublicByAdmin: false, topic: null })
    ).toBe(false);
  });

  it("議案のレポートは、広場の機能フラグに関係しない", () => {
    expect(
      canReactToReport({ ...published, plazaEnabled: false, topic: null })
    ).toBe(true);
  });

  it("議題のレポートは、クローズ後に本人と運営者が公開したものだけにできる（K6）", () => {
    expect(canReactToReport({ ...published, topic: closedTopic })).toBe(true);
  });

  it.each([
    ["オープン中", { topic: { status: "open", withdrawnAt: null } }],
    [
      "取り下げ済み",
      {
        topic: { status: "closed", withdrawnAt: "2026-11-20T00:00:00.000Z" },
      },
    ],
    ["本人が公開していない", { isPublicByUser: false, topic: closedTopic }],
    ["運営者が公開していない", { isPublicByAdmin: false, topic: closedTopic }],
    ["広場の機能フラグがオフ", { plazaEnabled: false, topic: closedTopic }],
  ])("議題のレポートは、%s ならできない", (_, override) => {
    expect(canReactToReport({ ...published, ...override })).toBe(false);
  });
});
