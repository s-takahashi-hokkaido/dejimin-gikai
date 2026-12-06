import "server-only";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { ArrowRight, CircleSlash, FileText, Undo2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { InterviewActionButtons } from "@/features/interview-config/client/components/interview-action-buttons";
import {
  InterviewDurationSection,
  type InterviewFeature,
  InterviewFeatureList,
  InterviewThemesSection,
} from "@/features/interview-config/client/components/interview-lp-sections";
import { topicInterviewNotices } from "@/features/interview-config/shared/utils/interview-consent-texts";
import {
  getInterviewReportCompleteLink,
  getSubjectDetailLink,
  getSubjectInterviewDisclosureLink,
} from "@/features/interview-config/shared/utils/interview-links";
import { InterviewStatusBadge } from "@/features/interview-session/client/components/interview-status-badge";
import {
  getLatestInterviewSession,
  type LatestInterviewSession,
} from "@/features/interview-session/server/loaders/get-latest-interview-session";
import { PlazaTopicAuthorLine } from "../../client/components/plaza-topic-author-line";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import { formatPlazaTopicAuthor } from "../../shared/utils/format-plaza-topic-author";
import { formatPlazaTopicSchedule } from "../../shared/utils/format-plaza-topic-schedule";
import { loadPlazaTopicInterview } from "../loaders/load-plaza-topic-interview";

/**
 * 議題のインタビューの説明ページ（/plaza/[topicId]/interview。P7）
 *
 * 議案のインタビューの説明ページ（InterviewLPPage）と同じ構成で、議題向けに次を変える。
 * - 作成者（名前と会派、候補者はその旨）を必ず出す（設計思想 2-2）
 * - 注意事項に、議員・候補者（議題の作成者に限らない）が回答を読むことと、
 *   受付が終わると回答の要約が自動で公開されることを書く（実装タスク分割 P7・D3 §4-4）
 * - 注意事項の下に、AIインタビューに関する情報開示（プロンプトの全文と集約レポートの作り方）へのリンクを出す。
 *   質問は作成者が決めるので、どう聞いているかを回答の前に確かめられるようにする（設計思想 2-2。D3 §9 の論点を、出す側で決めた）
 * - クローズ済みなら、開始・再開・やり直しのボタンを出さず「受付を終了しました」と出す
 *
 * 下書き・取り下げ済み・無い議題は 404。
 */
export async function PlazaTopicInterviewLPPage({
  topicId,
}: {
  topicId: string;
}) {
  const data = await loadPlazaTopicInterview(topicId);
  if (!data) {
    notFound();
  }

  const { topic, config, access } = data;
  const subject: InterviewSubjectRef = { kind: "topic", id: topic.id };
  const sessionInfo = await getLatestInterviewSession(config.id);
  const accepting = access === "accepting";

  return (
    <div className="flex flex-col gap-8 pb-8 pt-24 md:pt-12 bg-mirai-light-gradient">
      <div className="flex flex-col items-center gap-8 px-4">
        <Hero
          topic={topic}
          subject={subject}
          sessionInfo={sessionInfo}
          accepting={accepting}
        />
        <Overview topic={topic} subject={subject} />
        <InterviewDurationSection
          estimatedDuration={config.estimated_duration}
        />
        <InterviewThemesSection themes={config.themes} />
        <Notices />
        <div className="w-full max-w-[370px] mx-auto">
          <Link
            href={getSubjectInterviewDisclosureLink(subject)}
            className="text-xs text-black leading-[1.83] underline underline-offset-2 hover:opacity-70 transition-opacity"
          >
            AIインタビューに関する情報開示
          </Link>
        </div>
        <div className="flex flex-col w-full max-w-[370px] mx-auto space-y-4">
          {/* 受付終了の案内は見出しの下に1回だけ出す。下には戻るボタンだけを置く */}
          {accepting && (
            <Actions
              subject={subject}
              sessionInfo={sessionInfo}
              accepting={accepting}
            />
          )}
          <Button asChild variant="outline" className="w-full">
            <Link href={getSubjectDetailLink(subject)}>
              <Undo2 className="size-5" />
              <span>議題に戻る</span>
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

const TOPIC_FEATURES: InterviewFeature[] = [
  {
    iconSrc: "/icons/interview-ear.svg",
    iconSize: { w: 21, h: 29 },
    text: "AIがあなたの課題感や\nご経験をお聞きします",
  },
  {
    iconSrc: "/icons/interview-landmark.svg",
    iconSize: { w: 30, h: 29 },
    text: "回答は議員・候補者が読み、\n受付が終わるとレポートとして\n公開されます",
  },
];

function Hero({
  topic,
  subject,
  sessionInfo,
  accepting,
}: {
  topic: PlazaTopicDetail;
  subject: InterviewSubjectRef;
  sessionInfo: LatestInterviewSession | null;
  accepting: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-6 px-4">
      <div className="flex flex-col items-center gap-3">
        <div className="inline-flex items-center justify-center gap-2 px-6 py-2 mb-3 bg-primary rounded-2xl">
          <span className="text-[15px] font-medium text-white leading-tight">
            AIインタビュー広場
          </span>
        </div>
        <h1 className="text-2xl font-bold text-center leading-[1.5]">
          議題についてのAIインタビュー
        </h1>
        <Link
          href={getSubjectDetailLink(subject)}
          className="inline-flex items-center justify-center gap-2.5 px-4 py-2 bg-white rounded-xl hover:bg-gray-50 transition-opacity"
        >
          <span className="text-[15px] font-bold text-black leading-[1.87]">
            {topic.title}
          </span>
        </Link>
        <div className="flex flex-col items-center gap-1">
          <PlazaTopicAuthorLine author={topic.author} />
          <p className="text-sm font-medium text-mirai-text-muted">
            {formatPlazaTopicSchedule(topic)}
          </p>
        </div>
        {/* 受付を終えた議題では、途中のセッションを再開できないので「中断中」は出さない（回答完了だけ出す） */}
        {sessionInfo && (accepting || sessionInfo.status === "completed") && (
          <InterviewStatusBadge status={sessionInfo.status} />
        )}
      </div>

      <InterviewFeatureList features={TOPIC_FEATURES} />

      <div className="w-full max-w-[370px] mt-2 flex flex-col gap-3">
        <Actions
          subject={subject}
          sessionInfo={sessionInfo}
          accepting={accepting}
        />
      </div>
    </div>
  );
}

/**
 * 開始・再開・やり直しのボタン。受付を終えた議題では出さない
 *
 * 受付を終えた議題でも、自分の回答のレポートは見られるようにする（完了画面は本人だけが開ける）。
 */
function Actions({
  subject,
  sessionInfo,
  accepting,
}: {
  subject: InterviewSubjectRef;
  sessionInfo: LatestInterviewSession | null;
  accepting: boolean;
}) {
  if (accepting) {
    return (
      <InterviewActionButtons subject={subject} sessionInfo={sessionInfo} />
    );
  }

  const reportId =
    sessionInfo?.status === "completed" ? sessionInfo.reportId : null;

  return (
    <>
      <div className="flex items-start gap-2 rounded-2xl bg-white p-4">
        <CircleSlash
          className="mt-0.5 size-5 shrink-0 text-mirai-text-muted"
          aria-hidden
        />
        <div className="flex flex-col gap-1">
          <p className="text-[15px] font-bold leading-[1.6]">
            この議題の回答の受付は終了しました
          </p>
          <p className="text-sm leading-[1.7] text-mirai-text-secondary">
            回答をまとめたレポートは、議題のページに公開されます。
          </p>
        </div>
      </div>
      {reportId && (
        <Button
          asChild
          className="w-full bg-mirai-gradient text-black border border-black rounded-[100px] h-[48px] px-6 font-bold text-[15px] hover:opacity-90 transition-opacity flex items-center justify-center gap-4"
        >
          <Link href={getInterviewReportCompleteLink(reportId)}>
            <FileText className="size-5" />
            <span>自分の回答のレポートを確認する</span>
            <ArrowRight className="size-5" />
          </Link>
        </Button>
      )}
    </>
  );
}

function Overview({
  topic,
  subject,
}: {
  topic: PlazaTopicDetail;
  subject: InterviewSubjectRef;
}) {
  return (
    <div className="w-full max-w-[370px] mx-auto bg-white rounded-2xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        インタビュー概要
      </h2>
      <p className="text-[15px] font-normal text-black leading-[1.87]">
        {formatPlazaTopicAuthor(topic.author)}
        が市民に投げかけた問いについて、AIがあなたの経験や考えを深掘りするチャット型インタビューです。
      </p>
      <Button
        asChild
        variant="outline"
        className="w-full border border-black rounded-[100px] h-[48px] px-6 font-bold text-[15px] hover:opacity-90 transition-opacity flex items-center justify-center gap-4"
      >
        <Link href={getSubjectDetailLink(subject)}>
          <span>議題の詳細はこちら</span>
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </div>
  );
}

/** 注意事項。議員・候補者が回答を読むことと、自動公開を必ず書く（文面は topicInterviewNotices） */
function Notices() {
  const notices = topicInterviewNotices({
    councilName: siteConfig.councilName,
  });

  return (
    <div className="w-full max-w-[370px] mx-auto bg-white rounded-2xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        注意事項
      </h2>
      <ul className="list-disc space-y-3 pl-5 text-[13px] font-normal text-black leading-[1.69]">
        {notices.map((notice) => (
          <li key={notice}>{notice}</li>
        ))}
      </ul>
      <p className="text-[13px] leading-[1.69] text-black">
        詳しくは
        <Link
          href="/terms"
          target="_blank"
          className="underline underline-offset-2"
        >
          利用規約
        </Link>
        と
        <Link
          href="/privacy"
          target="_blank"
          className="underline underline-offset-2"
        >
          プライバシーポリシー
        </Link>
        をご覧ください。
      </p>
    </div>
  );
}
