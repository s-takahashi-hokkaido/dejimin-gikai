import {
  adminClient,
  cleanupTestInterviewTopic,
  createTestInterviewTopic,
  openTopicColumns,
} from "@test-utils/utils";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { POST } from "./route";

/**
 * 定期実行の内部 API（POST /api/plaza-topics/close-expired）の認証（P9）
 *
 * 認証の無い呼び出しは 401 にし、期限切れの議題にも触らない。
 * 認証が通った後の処理（クローズとレポートの作成）は topic-report-runner.integration.test.ts で確かめる。
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SECRET = "test-internal-secret";
const ENDPOINT = "http://localhost:3003/api/plaza-topics/close-expired";

let originalSecret: string | undefined;
const topicIds: string[] = [];

beforeAll(() => {
  originalSecret = process.env.REVALIDATE_SECRET;
  process.env.REVALIDATE_SECRET = SECRET;
});

afterAll(() => {
  // undefined を代入すると文字列 "undefined" が入るので、元が無ければ消す
  if (originalSecret === undefined) {
    delete process.env.REVALIDATE_SECRET;
  } else {
    process.env.REVALIDATE_SECRET = originalSecret;
  }
});

afterEach(async () => {
  for (const id of topicIds.splice(0)) {
    await cleanupTestInterviewTopic(id);
  }
});

async function createExpiredTopic() {
  const openedAt = new Date(Date.now() - 31 * DAY_MS);
  const topic = await createTestInterviewTopic(
    null,
    openTopicColumns({
      opened_at: openedAt.toISOString(),
      closes_at: new Date(openedAt.getTime() + 30 * DAY_MS).toISOString(),
    })
  );
  topicIds.push(topic.id);
  return topic;
}

async function statusOf(topicId: string) {
  const { data } = await adminClient
    .from("interview_topics")
    .select("status")
    .eq("id", topicId)
    .single();
  return data?.status;
}

function request(headers: Record<string, string> = {}) {
  return new Request(ENDPOINT, { method: "POST", headers });
}

describe("POST /api/plaza-topics/close-expired", () => {
  it.each([
    ["Authorization が無い", {}],
    ["トークンが違う", { Authorization: "Bearer wrong-secret" }],
    ["Bearer でない", { Authorization: SECRET }],
    ["Basic 認証", { Authorization: `Basic ${btoa(`user:${SECRET}`)}` }],
  ])("%s呼び出しは 401 にし、期限切れの議題に触らない", async (_label, headers) => {
    const topic = await createExpiredTopic();

    const response = await POST(request(headers));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(await statusOf(topic.id)).toBe("open");
  });

  it("REVALIDATE_SECRET が設定されていなければ、どのトークンでも 401", async () => {
    const topic = await createExpiredTopic();
    process.env.REVALIDATE_SECRET = "";
    try {
      const response = await POST(request({ Authorization: "Bearer " }));
      expect(response.status).toBe(401);
    } finally {
      process.env.REVALIDATE_SECRET = SECRET;
    }
    expect(await statusOf(topic.id)).toBe("open");
  });

  it("機能フラグがオフなら、認証が通っても何もしない", async () => {
    // 手元の .env（.env.example の既定）ではオンなので、REVALIDATE_SECRET と同じくテストの中だけ切り替える。
    // route は呼ばれた時点の env.plazaEnabled を読む
    const flags = env as { plazaEnabled: boolean };
    const original = flags.plazaEnabled;
    flags.plazaEnabled = false;
    try {
      const topic = await createExpiredTopic();

      const response = await POST(
        request({ Authorization: `Bearer ${SECRET}` })
      );

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ enabled: false });
      expect(await statusOf(topic.id)).toBe("open");
    } finally {
      flags.plazaEnabled = original;
    }
  });
});
