import { describe, expect, it } from "vitest";
import {
  interviewConsentItems,
  publicConsentTexts,
  topicDisclosureDataHandlingItems,
  topicInterviewNotices,
} from "./interview-consent-texts";

const council = { councilName: "札幌市議会" };

describe("interviewConsentItems", () => {
  it("議案の同意事項は、これまでと同じ", () => {
    expect(interviewConsentItems("bill", council)).toEqual([
      "回答の内容は、札幌市議会の議員や議員選挙の候補者が参照する場合があります。",
      "回答の内容は、AIの応答を作るため、米国のOpenAIに送信されます。",
      "インタビューの最後に公開を許可した場合、要約とやり取りの全文が結果ページで公開されます。",
      "回答の削除をご希望の場合は、結果ページのURLを添えてお問い合わせください。",
    ]);
  });

  describe("議題", () => {
    const items = interviewConsentItems("topic", council).join("\n");

    it("議題を出した人に限らず、議員・候補者が回答を読むことを示す", () => {
      expect(items).toContain(
        "回答の内容は、この議題を出した人に限らず、札幌市議会の議員・議員選挙の候補者と、このサイトの運営者が、受付中から読むことができます。"
      );
    });

    it("受付が終わると、回答の要約が自動で公開されることを示す", () => {
      expect(items).toContain(
        "受付が終わると、すべての回答をAIが要約したレポートが、自動でこのサイトに公開されます。"
      );
      expect(items).toContain(
        "公開を許可しなかった回答も、要約の材料になります。"
      );
    });

    it("個別の公開は、受付が終わった後だけであることを示す", () => {
      expect(items).toContain(
        "あなたの回答の要約とやり取りの全文も、受付が終わった後に結果ページで公開されます。"
      );
    });

    it("OpenAI への送信と、削除の問い合わせ先は議案と同じ", () => {
      const billItems = interviewConsentItems("bill", council);
      expect(items).toContain(billItems[1]);
      expect(items).toContain(billItems[3]);
    });
  });
});

describe("topicInterviewNotices", () => {
  const notices = topicInterviewNotices(council).join("\n");

  it("開始前の説明に、議員・候補者が読むことと自動公開を書く", () => {
    expect(notices).toContain("この議題を出した人に限らず");
    expect(notices).toContain("議員・議員選挙の候補者");
    expect(notices).toContain("自動でこのサイトに公開されます");
  });
});

describe("publicConsentTexts", () => {
  const site = { siteName: "デジ民議会", managingParty: "" };

  it("議案の文面は、これまでと同じ", () => {
    expect(publicConsentTexts("bill", site)).toEqual({
      checkItems: [
        "公開を許可した場合、今後デジ民議会にあなたのご意見が匿名で掲載されることがあります。",
        "さまざまな当事者の意見が公開されることで、より深い議案議論が実現できます。",
      ],
      privateNote:
        "非公開で提出した場合でも、ご意見は政策検討に活用させていただきます。",
    });
    expect(
      publicConsentTexts("bill", { ...site, managingParty: "テスト党" })
        .privateNote
    ).toBe(
      "非公開で提出した場合でも、ご意見はテスト党の政策検討に活用させていただきます。"
    );
  });

  it("議題では、公開は受付が終わった後で、非公開でも要約の材料になることを示す", () => {
    const texts = publicConsentTexts("topic", site);
    expect(texts.checkItems[0]).toContain("議題の受付が終わった後に");
    expect(texts.privateNote).toContain(
      "議員・候補者とこのサイトの運営者が読む"
    );
    expect(texts.privateNote).toContain(
      "レポート（すべての回答の要約）の材料になります"
    );
  });
});

describe("topicDisclosureDataHandlingItems", () => {
  const texts = topicDisclosureDataHandlingItems(council).map(
    (item) => item.text
  );

  it("同意事項と同じ文面で、議員・候補者が読むこと・自動公開・個別の公開を書く", () => {
    const consent = interviewConsentItems("topic", council);

    // 回答を読む人・OpenAI への送信は、同意事項と1文字も変えない
    expect(texts).toContain(consent[0]);
    expect(texts).toContain(consent[3]);
    // 自動公開と個別の公開は、同意事項の文で始める
    expect(texts.some((text) => text.startsWith(consent[1]))).toBe(true);
    expect(texts.some((text) => text.startsWith(consent[2]))).toBe(true);
  });

  it("レポートに原文は載らず、作成者は編集・非公開にできないことを書く", () => {
    const report = texts.find((text) =>
      text.includes("自動でこのサイトに公開")
    );
    expect(report).toContain("回答の原文は載りません");
    expect(report).toContain(
      "議題を出した人は、レポートを編集することも、非公開にすることもできません。"
    );
  });
});
