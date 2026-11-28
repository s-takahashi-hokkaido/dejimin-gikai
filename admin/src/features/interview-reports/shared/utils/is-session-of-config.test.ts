import { describe, expect, it } from "vitest";
import { isSessionOfConfig } from "./is-session-of-config";

const CONFIG_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_CONFIG_ID = "22222222-2222-2222-2222-222222222222";

describe("isSessionOfConfig", () => {
  it("同じ設定のセッションなら true", () => {
    expect(
      isSessionOfConfig({ interview_config_id: CONFIG_ID }, CONFIG_ID)
    ).toBe(true);
  });

  it("ほかの設定のセッションなら false", () => {
    expect(
      isSessionOfConfig({ interview_config_id: OTHER_CONFIG_ID }, CONFIG_ID)
    ).toBe(false);
  });
});
