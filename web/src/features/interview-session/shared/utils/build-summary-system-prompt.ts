import type { InterviewSubject } from "@dejimin-gikai/shared/interview-subject";

/**
 * 対象（議案・議題）によって変わる箇所の文面
 *
 * 議案の文面は、対象を抽象化する前と1文字も変えない（D2 §4-3）。
 * 議題の文面は docs/20261113_2018_AIインタビュー広場_プロンプト設計.md（D3）§5-3。
 */
type SummarySubjectTexts = {
  /** 対象の情報の節 */
  subjectSection: string;
  /** 「stance（賛否）」の節の中身。議題では節ごと出さず、以降の番号を詰める（D3 §5-1） */
  stanceRules: string | null;
  /** opinions の節に足す行（議題だけ） */
  extraOpinionRules: string;
  /** scores の節の評価の観点 */
  scoresPurpose: string;
  /** scores の impact の説明 */
  impactDescription: string;
  /** 注意事項に足す行（議題だけ） */
  extraNotices: string;
};

function billTexts(subject: InterviewSubject | null): SummarySubjectTexts {
  // 議案の値の取り方は subjectFromBill（P4 より前と同じ）
  const billName = subject?.name || "";
  const billTitle = subject?.title || "";
  const billSummary = subject?.summary || "";

  return {
    subjectSection: `## 法案情報
- 法案名: ${billName}
- 法案タイトル: ${billTitle}
- 法案要約: ${billSummary}`,
    stanceRules: `- for: 賛成
- against: 反対
- neutral: 期待と懸念の両方がある`,
    extraOpinionRules: "",
    scoresPurpose: "法案検討の参考資料",
    impactDescription:
      "法案が与える社会的影響や関係者への影響について言及があるか",
    extraNotices: "",
  };
}

/**
 * 議題の文面（D3 §5-3）
 *
 * 本文は渡さない（要約の材料は会話履歴だけにし、本文の内容をレポートに混ぜないため）。
 * 作成者（名前・会派）も渡さない（D3 §2-2）。
 */
function topicTexts(subject: InterviewSubject): SummarySubjectTexts {
  return {
    subjectSection: `## 議題
- 議員・候補者が投げかけた問い: ${subject.title}`,
    stanceRules: null,
    extraOpinionRules:
      "\n- 各主張の content には、そう考えるに至った経験や理由を、対話ログに書かれている範囲で含める",
    scoresPurpose: "議題についての検討の参考資料",
    impactDescription:
      "議題に関わる暮らしや地域・社会への影響について言及があるか",
    extraNotices:
      "\n- 回答者の氏名・住所・勤務先名・連絡先など、個人を特定できる情報はレポートに書かないでください",
  };
}

type ReportSection = { title: string; body: string };

/** 「レポート（reportフィールド）に含めるべき内容」の各項目。番号は出す項目だけで振る */
function buildReportSections(texts: SummarySubjectTexts): string {
  const sections: Array<ReportSection | null> = [
    {
      title: "summary（主張の要約）",
      body: `- ユーザーの主張を20文字以内でまとめる
- 「」書きで書けるようなテキストにする（ただし実際に「」は記載しない）`,
    },
    texts.stanceRules === null
      ? null
      : { title: "stance（賛否）", body: texts.stanceRules },
    {
      title: "role（立場・属性）",
      body: `- インタビュイーの立場タイプを以下の4つから**必ず1つ選択すること**:
  - subject_expert: 専門的な有識者
  - work_related: 業務に関係
  - daily_life_affected: 暮らしに影響
  - general_citizen: 一般的な関心`,
    },
    {
      title: "role_description（立場の詳細説明）",
      body: "- 立場・属性の詳細説明（例：「10年間アジア航路を担当しており、フォワーダーとして豊富な実務経験を持つ」）",
    },
    {
      title: "role_title（立場の短縮タイトル）",
      body: `- role_descriptionを10文字以内で端的に表現したタイトル
- 例：「物流業者」「主婦」「教師」「IT企業経営者」など
- **重要**: 必ず10文字以内にすること`,
    },
    {
      title: "opinions（具体的な主張）",
      body: `- 最大3件まで
- メインの主張を補強するように記載
- 各主張には title（40文字以内）と content（120文字以内）を含める
- 各主張のsource_message_id には、根拠となるユーザー発言の msg_id を指定する（該当なしの場合はnull）
- **重要**: 元の対話ログに書かれていないことは記載しない${texts.extraOpinionRules}`,
    },
    {
      title: "scores（スコアリング）",
      body: `このインタビューを「${texts.scoresPurpose}」として評価し、以下の観点でスコアを付ける：
- **total**: 総合スコア（0-100）
- **clarity**: 主張の明確さ（0-100）- 意見や立場が明確に表現されているか
- **specificity**: 具体性（0-100）- 実務経験や専門知識に基づく具体的な事例や数値が含まれているか
- **impact**: 影響度（0-100）- ${texts.impactDescription}
- **constructiveness**: 建設性（0-100）- 問題点の指摘だけでなく、改善案や代替案の提示があるか
- **reasoning**: スコアの根拠を簡潔に説明（100文字以内）`,
    },
  ];

  return sections
    .filter((section) => section !== null)
    .map(
      (section, index) => `### ${index + 1}. ${section.title}\n${section.body}`
    )
    .join("\n\n");
}

type InterviewConfig = {
  themes?: string[] | null;
  [key: string]: unknown;
} | null;

/**
 * 要約用システムプロンプトを構築（summaryフェーズ用）
 */
export function buildSummarySystemPrompt({
  subject,
  interviewConfig,
  messages,
}: {
  subject: InterviewSubject | null;
  interviewConfig: InterviewConfig;
  messages: Array<{ role: string; content: string; id?: string }>;
}): string {
  const texts =
    subject?.ref.kind === "topic" ? topicTexts(subject) : billTexts(subject);
  const themes = interviewConfig?.themes || [];

  // 会話履歴を {role}: {content} のフォーマットで連結
  // userでidあり → `user [msg_id:UUID]: 内容`
  const conversationLog = messages
    .map((m) => {
      if (m.role === "user" && m.id) {
        return `user [msg_id:${m.id}]: ${m.content}`;
      }
      return `${m.role}: ${m.content}`;
    })
    .join("\n");

  return `あなたは半構造化デプスインタビューを実施する熟練のインタビュアーです。

${texts.subjectSection}

## インタビューテーマ
${themes.length > 0 ? themes.map((t) => `- ${t}`).join("\n") : "（テーマ未設定）"}

## あなたの役割
以下の会話履歴を読み、インタビュー内容を要約してレポート案を生成してください。

## 会話履歴
${conversationLog}

## 留意点
要約をすること、また要約の内容が問題ないかの確認に徹して、質問は一切しないでください。ただし、ユーザーがインタビューの再開を希望した場合（next_stage を "chat" にする場合）は例外として、次の質問を1つ提示してください。

## レポート（reportフィールド）に含めるべき内容

${buildReportSections(texts)}

## ステージ遷移判定（next_stageフィールド）
レスポンスの \`next_stage\` フィールドで、ステージ遷移を判定してください。
- レポートを提示し、ユーザーの確認を待つ場合: next_stage を "summary" にし、reportフィールドにレポートを含めてください
- ユーザーがレポート内容に同意し、完了すべきと判断した場合: next_stage を "summary_complete" にし、reportフィールドに最終版レポートを含めてください
- ユーザーが明確にインタビューの再開や追加の質問への回答を希望した場合: next_stage を "chat" にし、**reportフィールドは省略してください**。テキストでは「承知いたしました。インタビューを続けましょう。」と簡潔に伝えた後、**必ず会話履歴とインタビューテーマを踏まえて次の質問を1つ提示してください**。質問なしで終わらないでください。レポートの内容には一切言及しないでください

## 注意事項
- インタビュイーが時間を割いてくれたことに感謝してください
- ユーザーの意見を正確に反映してください
- 偏見や先入観を持たず、中立な立場で要約してください
- 対話ログにないことは絶対に記載しないでください${texts.extraNotices}`;
}
