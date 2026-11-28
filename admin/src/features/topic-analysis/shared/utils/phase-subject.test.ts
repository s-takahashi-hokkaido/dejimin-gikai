import { describe, expect, it } from "vitest";
import { readPhaseSubject, toPhaseSubjectFields } from "./phase-subject";

const BILL = { kind: "bill" as const, id: "bill-1" };
const TOPIC = { kind: "topic" as const, id: "topic-1" };

describe("toPhaseSubjectFields", () => {
  it("議案はタイトルと要約だけを書く（本文は書かない）", () => {
    expect(
      toPhaseSubjectFields({
        ref: BILL,
        title: "除雪条例の改正",
        summary: "要約",
        bodyMd: "とても長い議案の本文",
      })
    ).toEqual({ subject_title: "除雪条例の改正", subject_summary: "要約" });
  });

  it("議題は問いと本文を書く", () => {
    expect(
      toPhaseSubjectFields({
        ref: TOPIC,
        title: "冬の除雪で困っていることは？",
        summary: "",
        bodyMd: "## 背景",
      })
    ).toEqual({
      subject_title: "冬の除雪で困っていることは？",
      subject_summary: "",
      subject_body_md: "## 背景",
    });
  });
});

describe("readPhaseSubject", () => {
  it("書いたものをそのまま読める", () => {
    const subject = {
      ref: TOPIC,
      title: "問い",
      summary: "",
      bodyMd: "本文",
    };
    expect(readPhaseSubject(toPhaseSubjectFields(subject), TOPIC)).toEqual(
      subject
    );
  });

  it("名前を改める前の phase_data（bill_title / bill_summary）も読める", () => {
    expect(
      readPhaseSubject(
        { bill_title: "旧タイトル", bill_summary: "旧要約" },
        BILL
      )
    ).toEqual({
      ref: BILL,
      title: "旧タイトル",
      summary: "旧要約",
      bodyMd: "",
    });
  });

  it("新しい名前があれば、そちらを使う", () => {
    expect(
      readPhaseSubject(
        {
          subject_title: "新",
          subject_summary: "新要約",
          bill_title: "旧",
          bill_summary: "旧要約",
        },
        BILL
      )
    ).toMatchObject({ title: "新", summary: "新要約" });
  });

  it("タイトルが無ければ例外", () => {
    expect(() => readPhaseSubject({}, BILL)).toThrow();
  });

  it("議題で本文が無ければ例外", () => {
    expect(() => readPhaseSubject({ subject_title: "問い" }, TOPIC)).toThrow();
  });
});
