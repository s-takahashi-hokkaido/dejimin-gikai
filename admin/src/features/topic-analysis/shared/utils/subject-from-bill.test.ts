import { describe, expect, it } from "vitest";
import { subjectFromBill } from "./subject-from-bill";

const bill = { id: "bill-1", name: "札幌市除雪条例の一部を改正する条例案" };

const content = (
  difficulty_level: "normal" | "hard",
  suffix: string
): {
  difficulty_level: string;
  title: string;
  summary: string;
  content: string;
} => ({
  difficulty_level,
  title: `タイトル${suffix}`,
  summary: `要約${suffix}`,
  content: `本文${suffix}`,
});

describe("subjectFromBill", () => {
  it("ふつう（normal）のコンテンツのタイトル・要約・本文を使う", () => {
    expect(
      subjectFromBill(bill, [content("hard", "（難）"), content("normal", "")])
    ).toEqual({
      ref: { kind: "bill", id: "bill-1" },
      title: "タイトル",
      name: "札幌市除雪条例の一部を改正する条例案",
      summary: "要約",
      bodyMd: "本文",
    });
  });

  it("ふつうのコンテンツが無ければ、タイトルは議案名、要約と本文は空", () => {
    expect(subjectFromBill(bill, [content("hard", "（難）")])).toEqual({
      ref: { kind: "bill", id: "bill-1" },
      title: "札幌市除雪条例の一部を改正する条例案",
      name: "札幌市除雪条例の一部を改正する条例案",
      summary: "",
      bodyMd: "",
    });
  });
});
