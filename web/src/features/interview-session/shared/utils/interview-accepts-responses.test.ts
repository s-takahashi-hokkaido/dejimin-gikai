import { describe, expect, it } from "vitest";
import { interviewConfigAcceptsResponses } from "./interview-accepts-responses";

const TOPIC_ID = "11111111-1111-1111-1111-111111111111";
const PLAZA_ON = { plazaEnabled: true };

describe("interviewConfigAcceptsResponses", () => {
  it.each([
    true,
    false,
  ])("議案の設定は、広場のフラグ（%s）によらず受け付ける", (plazaEnabled) => {
    expect(
      interviewConfigAcceptsResponses(
        { interview_topic_id: null, interview_topics: null },
        { plazaEnabled }
      )
    ).toBe(true);
  });

  it("オープン中の議題の設定は受け付ける", () => {
    expect(
      interviewConfigAcceptsResponses(
        {
          interview_topic_id: TOPIC_ID,
          interview_topics: { status: "open", withdrawn_at: null },
        },
        PLAZA_ON
      )
    ).toBe(true);
  });

  it("広場のフラグがオフなら、オープン中の議題でも受け付けない（公開前は API からも答えられない）", () => {
    expect(
      interviewConfigAcceptsResponses(
        {
          interview_topic_id: TOPIC_ID,
          interview_topics: { status: "open", withdrawn_at: null },
        },
        { plazaEnabled: false }
      )
    ).toBe(false);
  });

  it.each([
    { status: "closed", withdrawn_at: null },
    { status: "draft", withdrawn_at: null },
    { status: "open", withdrawn_at: "2026-11-20T00:00:00.000Z" },
  ])("オープン中でない議題の設定は受け付けない: %j", (topic) => {
    expect(
      interviewConfigAcceptsResponses(
        { interview_topic_id: TOPIC_ID, interview_topics: topic },
        PLAZA_ON
      )
    ).toBe(false);
  });

  it("議題の行が引けない議題の設定は受け付けない", () => {
    expect(
      interviewConfigAcceptsResponses(
        { interview_topic_id: TOPIC_ID, interview_topics: null },
        PLAZA_ON
      )
    ).toBe(false);
  });
});
