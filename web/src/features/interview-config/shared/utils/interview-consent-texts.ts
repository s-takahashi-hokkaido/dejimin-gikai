import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";

/**
 * インタビューの開始前の説明・同意・提出時の公開設定の文面
 *
 * 議案の文面は、対象を抽象化する前と同じ。
 * 議題（AIインタビュー広場）では、次の2つを回答の前に必ず示す（実装タスク分割 P7・機能設計 §9・D3 §4-4）。
 * AI の最初の発言に任せると言い漏れや言い換えが起きるので、画面に固定の文面で出す。
 *
 * - 回答は、議題を出した人に限らず、議員・候補者（と運営者）が受付中から読む（K1）
 * - 受付が終わると、回答の要約（集約レポート）が自動で公開される（決定事項5・6）
 */

type CouncilTexts = {
  /** 議会の名前（siteConfig.councilName） */
  councilName: string;
};

/** 議題の回答を誰が読むか（K1。管理画面にログインできる議員・候補者・運営者） */
export function topicResponseReadersNotice({ councilName }: CouncilTexts) {
  return `回答の内容は、この議題を出した人に限らず、${councilName}の議員・議員選挙の候補者と、このサイトの運営者が、受付中から読むことができます。`;
}

/** 議題の受付が終わったときの自動公開（決定事項5・6） */
export const TOPIC_AUTO_PUBLISH_NOTICE =
  "受付が終わると、すべての回答をAIが要約したレポートが、自動でこのサイトに公開されます。";

/** 個別レポート（回答者1人ごと）の公開はクローズ後に限る（K6） */
export const TOPIC_INDIVIDUAL_REPORT_NOTICE =
  "インタビューの最後に公開を許可した場合は、あなたの回答の要約とやり取りの全文も、受付が終わった後に結果ページで公開されます。";

const OPENAI_NOTICE =
  "回答の内容は、AIの応答を作るため、米国のOpenAIに送信されます。";

const DELETION_NOTICE =
  "回答の削除をご希望の場合は、結果ページのURLを添えてお問い合わせください。";

/** 同意モーダル（インタビューを始める前）に並べる事項 */
export function interviewConsentItems(
  kind: InterviewSubjectKind,
  texts: CouncilTexts
): string[] {
  if (kind === "topic") {
    return [
      topicResponseReadersNotice(texts),
      `${TOPIC_AUTO_PUBLISH_NOTICE}公開を許可しなかった回答も、要約の材料になります。`,
      TOPIC_INDIVIDUAL_REPORT_NOTICE,
      OPENAI_NOTICE,
      DELETION_NOTICE,
    ];
  }
  return [
    `回答の内容は、${texts.councilName}の議員や議員選挙の候補者が参照する場合があります。`,
    OPENAI_NOTICE,
    "インタビューの最後に公開を許可した場合、要約とやり取りの全文が結果ページで公開されます。",
    DELETION_NOTICE,
  ];
}

/** 議題のインタビューの説明ページ（LP）の「注意事項」 */
export function topicInterviewNotices(texts: CouncilTexts): string[] {
  return [
    "このインタビューはAIが対話形式で実施します。リラックスして、ご自身の考えや経験をお聞かせください。",
    topicResponseReadersNotice(texts),
    TOPIC_AUTO_PUBLISH_NOTICE,
    TOPIC_INDIVIDUAL_REPORT_NOTICE,
    "氏名・住所・連絡先など、ご自身や他人を特定できる情報は書かないでください。",
  ];
}

/** 情報開示ページの「回答データの取り扱い」の1項目 */
export type DisclosureDataHandlingItem = {
  label: string;
  text: string;
};

/**
 * 議題のAIインタビューの情報開示ページの「回答データの取り扱い」
 *
 * 同意事項・説明ページと同じ文面を使い、ずれないようにする。
 * 集約レポートに載るのは AI の要約で、回答の原文は載せない（実装タスク分割 P10。プライバシーポリシー第7条）。
 * 個別の結果ページは、本人と運営者の両方が公開したものだけを、受付が終わった後に出す（K6）。
 */
export function topicDisclosureDataHandlingItems(
  texts: CouncilTexts
): DisclosureDataHandlingItem[] {
  return [
    {
      label: "AI学習への非利用",
      text: "入力されたデータがAIモデルの学習に再利用されることはありません。",
    },
    { label: "外部への送信", text: OPENAI_NOTICE },
    { label: "回答を読む人", text: topicResponseReadersNotice(texts) },
    {
      label: "レポートの自動公開",
      text: `${TOPIC_AUTO_PUBLISH_NOTICE}公開を許可しなかった回答も、要約の材料になります。レポートに載るのはAIの要約で、回答の原文は載りません。議題を出した人は、レポートを編集することも、非公開にすることもできません。`,
    },
    {
      label: "結果ページの公開",
      text: `${TOPIC_INDIVIDUAL_REPORT_NOTICE}公開を許可しなかった場合、あなたの結果ページは公開されません。`,
    },
  ];
}

type PublicConsentTexts = {
  /** サイト名（siteConfig.siteName） */
  siteName: string;
  /** ページを管理する政党名（siteConfig.managingParty）。空なら省く */
  managingParty: string;
};

/** 提出時の公開設定のモーダルの文面 */
export function publicConsentTexts(
  kind: InterviewSubjectKind,
  { siteName, managingParty }: PublicConsentTexts
): { checkItems: string[]; privateNote: string } {
  if (kind === "topic") {
    return {
      checkItems: [
        `公開を許可した場合、議題の受付が終わった後に、${siteName}にあなたのご意見が匿名で掲載されます。`,
        "さまざまな立場の意見が公開されることで、議題についての議論が深まります。",
      ],
      privateNote:
        "非公開で提出した場合も、回答は議員・候補者とこのサイトの運営者が読むことができ、受付が終わった後に公開されるレポート（すべての回答の要約）の材料になります。",
    };
  }
  return {
    checkItems: [
      `公開を許可した場合、今後${siteName}にあなたのご意見が匿名で掲載されることがあります。`,
      "さまざまな当事者の意見が公開されることで、より深い議案議論が実現できます。",
    ],
    privateNote: managingParty
      ? `非公開で提出した場合でも、ご意見は${managingParty}の政策検討に活用させていただきます。`
      : "非公開で提出した場合でも、ご意見は政策検討に活用させていただきます。",
  };
}
