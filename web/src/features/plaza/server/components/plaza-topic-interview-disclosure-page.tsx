import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import {
  TOPIC_REPORT_SUFFICIENT_RESPONSES,
  TOPIC_SUMMARY_HEADINGS,
} from "@dejimin-gikai/shared/topic-report";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { siteConfig } from "@/config/site.config";
import { topicDisclosureDataHandlingItems } from "@/features/interview-config/shared/utils/interview-consent-texts";
import {
  getSubjectDetailLink,
  getSubjectInterviewLPLink,
} from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import type { PlazaTopicDisclosure } from "../../shared/utils/build-plaza-topic-disclosure";
import { formatPlazaTopicAuthor } from "../../shared/utils/format-plaza-topic-author";
import { PLAZA_PATH } from "../../shared/utils/plaza-list-params";
import { loadPlazaTopicDisclosure } from "../loaders/load-plaza-topic-disclosure";

/**
 * 議題のAIインタビューに関する情報開示（/plaza/[topicId]/interview/disclosure）
 *
 * 議案の情報開示ページ（InterviewDisclosurePage）と同じく、AI に与えている指示（プロンプト）の全文とモデルを出す。
 * 議題では次を変える・足す。
 * - 回答データの取り扱いは議題の同意事項と同じ文面（議員・候補者が読む・受付終了後の自動公開・個別の公開はクローズ後）
 * - 質問は議題を出した人が作って確定したもので、運営者も AI も中立性を点検・修正しないことを書く（設計思想 2-2）
 * - 受付終了後の集約レポートの作り方（材料・手順・モデル・回答数の扱い）を書く（設計思想 2-5・2-8・2-9）
 *
 * 下書き・取り下げ済み・無い議題・設定が無い議題は 404。クローズ済みの議題でも出す。
 */
export async function PlazaTopicInterviewDisclosurePage({
  topicId,
}: {
  topicId: string;
}) {
  const data = await loadPlazaTopicDisclosure(topicId);
  if (!data) {
    notFound();
  }

  const { topic, disclosure } = data;
  const subject: InterviewSubjectRef = { kind: "topic", id: topic.id };

  return (
    <div className="flex flex-col gap-8 pb-8 bg-mirai-light-gradient">
      <div className="flex flex-col gap-8 px-4 pt-24 md:pt-12 max-w-[600px] mx-auto w-full">
        <DisclosureBreadcrumb subject={subject} />
        <StaticSection topic={topic} />
        <PromptSection topic={topic} disclosure={disclosure} />
        <ReportSection analysisModel={disclosure.analysisModel} />
        <DisclosureBreadcrumb subject={subject} />
      </div>
    </div>
  );
}

function DisclosureBreadcrumb({ subject }: { subject: InterviewSubjectRef }) {
  return (
    <Breadcrumb
      items={[
        { label: "TOP", href: "/" },
        { label: "AIインタビュー広場", href: PLAZA_PATH },
        { label: "議題", href: getSubjectDetailLink(subject) },
        { label: "AIインタビュー", href: getSubjectInterviewLPLink(subject) },
        { label: "情報開示" },
      ]}
    />
  );
}

function StaticSection({ topic }: { topic: PlazaTopicDetail }) {
  const dataHandlingItems = topicDisclosureDataHandlingItems({
    councilName: siteConfig.councilName,
  });

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-black leading-[1.5] my-4">
        AIインタビューに関する情報開示
      </h1>
      <div className="bg-white rounded-2xl p-6 space-y-4">
        <h2 className="text-[22px] font-bold text-black leading-[1.64]">
          AIインタビューの透明性および技術仕様に関する開示事項
        </h2>
        <div className="text-sm leading-[1.83] text-black space-y-4">
          <div>
            <p className="font-bold">1. 実施目的</p>
            <p className="mt-1">
              このインタビューは、{formatPlazaTopicAuthor(topic.author)}
              が市民に投げかけた問い（議題）について、AIがあなたの経験や考えを聞き取るものです。集めた回答は、議員・候補者が市民の声を知るための資料になり、受付が終わった後に、すべての回答をまとめたレポートとして公開されます。
            </p>
          </div>

          <div>
            <p className="font-bold">2. 透明性の担保（プロンプトの開示）</p>
            <p className="mt-1">
              AIがブラックボックス化することを避け、回答する前にAIの振る舞いを確かめられるよう、AIインタビュアーに与えている指示書（プロンプト）の全文を、下に公開しています。
            </p>
            <p className="mt-1">
              インタビューのテーマと質問は、議題を出した議員・候補者がAIの提案をもとに作り、確定したものです。運営者もAIも、質問の中立性を点検したり、書き換えたりはしていません。誰がどのように聞いているかを、ご自身で確かめてください。
            </p>
          </div>

          <div>
            <p className="font-bold">3. 回答データの取り扱い</p>
            <ul className="mt-2 space-y-2 list-none">
              {dataHandlingItems.map((item) => (
                <li key={item.label}>
                  <span className="font-bold">{item.label}：</span>
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function PromptSection({
  topic,
  disclosure,
}: {
  topic: PlazaTopicDetail;
  disclosure: PlazaTopicDisclosure;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-black leading-[1.5]">
        AIに与えられているプロンプト
      </h1>

      <div className="bg-white rounded-2xl p-6 space-y-4">
        <p className="text-[15px] font-normal text-black leading-[1.87]">
          議題「{topic.title}」に関するAIインタビューにおけるプロンプト
        </p>

        <div className="space-y-2">
          <p className="text-sm font-bold text-black">使用モデル</p>
          <p className="text-sm leading-[1.83] text-black">
            対話エンジンには以下のモデルを採用しています。
          </p>
          <ul className="text-sm leading-[1.83] text-black">
            <li>対話： {disclosure.chatModel}</li>
            <li>要約・レポート生成： {disclosure.summaryModel}</li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-bold text-black">
            インタビュー用プロンプト（指示書）
          </p>
          <p className="text-sm leading-[1.83] text-black">
            インタビューを始めた時点でAIに与えられるプロンプトです。インタビューの進み具合（聞き終えた質問・残りの目安時間）に応じて、進行の指示の部分が変わります。
          </p>
          <pre className="text-sm leading-[1.83] text-black whitespace-pre-wrap break-words">
            {disclosure.systemPrompt}
          </pre>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 space-y-4">
        <div className="space-y-2">
          <p className="text-sm font-bold text-black">
            要約・レポート生成用プロンプト（指示書）
          </p>
          <p className="text-sm leading-[1.83] text-black">
            インタビューの終わりに、あなたの回答を結果ページのレポートにまとめる際にAIに与えられるプロンプトです。実際には、「会話履歴」の欄にあなたとのやり取りの全文が入ります。
          </p>
          <pre className="text-sm leading-[1.83] text-black whitespace-pre-wrap break-words">
            {disclosure.summaryPrompt}
          </pre>
        </div>
      </div>
    </div>
  );
}

/** 受付終了後の集約レポートの作り方（admin の論点分析。機能設計 §6） */
const REPORT_STEPS = [
  "回答ごとの要約から、主張（タイトルと説明）を取り出します",
  "主張から論点を抽出し、似た論点を統合します",
  "それぞれの主張を、論点に分類します",
  "論点ごとに、どのような考えとその理由があるかをまとめます",
  `全体のまとめを作ります。「${TOPIC_SUMMARY_HEADINGS.agreements}」と「${TOPIC_SUMMARY_HEADINGS.disagreements}」を必ず含めます`,
];

function ReportSection({ analysisModel }: { analysisModel: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-black leading-[1.5]">
        受付終了後のレポートの作り方
      </h1>

      <div className="bg-white rounded-2xl p-6 space-y-4 text-sm leading-[1.83] text-black">
        <p>
          議題の受付が終わると、その時点で回答を終えているインタビューをもとに、AIが自動でレポートを作り、議題のページに公開します。途中で中断したインタビューは含めません。
        </p>

        <div className="space-y-2">
          <p className="font-bold">作り方</p>
          <ol className="list-decimal space-y-1 pl-5">
            {REPORT_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>
            AIに渡すのは、議題の問いと本文、回答ごとの要約の主張と回答者の立場（AIが要約の際に推定したもの）です。回答者とのやり取りの全文と、議題を出した人の名前・会派は渡しません。
          </p>
        </div>

        <div className="space-y-2">
          <p className="font-bold">読み方の注意</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              賛成・反対の割合ではなく、どのような論点があり、どこで考えが一致し、どこで分かれているかを中心にまとめます。
            </li>
            <li>
              回答が{TOPIC_REPORT_SUFFICIENT_RESPONSES}
              件未満のときは、傾向として読むには不十分であることを、レポートに明記します。回答が無いときは、レポートを作りません。
            </li>
            <li>
              レポートは回答した人の声をまとめたもので、市民全体の意見の縮図ではありません。
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="font-bold">使用モデル</p>
          <p>レポートの作成： {analysisModel}</p>
        </div>
      </div>
    </div>
  );
}
