import "server-only";

import Image from "next/image";
import { notFound } from "next/navigation";
import { PublicStatusSection } from "@/features/interview-report/client/components/public-status-section";
import { getInterviewReportById } from "@/features/interview-report/server/loaders/get-interview-report-by-id";
import { getAuthenticatedUser } from "@/features/interview-session/server/utils/verify-session-ownership";
import { getInterviewMessages } from "@/features/interview-session/server/loaders/get-interview-messages";
import { PlazaTopicAuthorLine } from "@/features/plaza/client/components/plaza-topic-author-line";
import { cn } from "@/lib/utils";
import { ExpertRegistrationSection } from "../../client/components/expert-registration-section";
import { ReportContent } from "../../shared/components/report-content";
import { isExpertRegistrationTargetRole } from "../../shared/utils/expert-registration-validation";
import { parseOpinions } from "../../shared/utils/format-utils";
import {
  calculateDuration,
  countCharacters,
} from "../../shared/utils/report-utils";
import { getExpertRegistrationStatus } from "../loaders/get-expert-registration-status";
import { getReportSubjectView } from "../loaders/get-report-subject-view";

interface ReportCompletePageProps {
  reportId: string;
}

export async function ReportCompletePage({
  reportId,
}: ReportCompletePageProps) {
  // レポートIDから全ての情報を取得
  // 完了ページなので、所有者のみが閲覧できるように制限する
  const report = await getInterviewReportById(reportId, { onlyOwner: true });

  if (!report) {
    notFound();
  }

  const isExpertRole = isExpertRegistrationTargetRole(report.role);
  const authResult = await getAuthenticatedUser();

  // 対象（議案・議題）とメッセージ・有識者登録状況を並列取得
  const [subject, messages, isExpertRegistered] = await Promise.all([
    getReportSubjectView(report.subject),
    getInterviewMessages(report.interview_session_id),
    isExpertRole && authResult.authenticated
      ? getExpertRegistrationStatus(authResult.userId)
      : Promise.resolve(false),
  ]);

  if (!subject) {
    notFound();
  }
  const isTopic = subject.ref.kind === "topic";

  const opinions = parseOpinions(report.opinions);
  const duration = calculateDuration(
    report.session_started_at,
    report.session_completed_at
  );
  const characterCount = countCharacters(messages);

  return (
    <div className="min-h-dvh bg-mirai-surface">
      {/* 議案サムネイル画像（議題には無い） */}
      {subject.thumbnailUrl && (
        <div className="relative w-full h-[320px]">
          <Image
            src={subject.thumbnailUrl}
            alt={subject.title}
            fill
            className="object-cover"
          />
        </div>
      )}

      {/* ヘッダーセクション */}
      <div
        className={cn(
          "bg-white rounded-b-[32px] px-4 py-8",
          // サムネイルが無いときは、固定のヘッダーの下から始める
          !subject.thumbnailUrl && "pt-24 md:pt-8"
        )}
      >
        <div className="flex flex-col items-center gap-4">
          {/* 完了イラスト */}
          <Image
            src="/illustrations/interview-complete.svg"
            alt="完了"
            width={236}
            height={152}
          />

          {/* 完了メッセージ */}
          <h1 className="text-2xl font-bold text-center text-gray-800 leading-relaxed">
            提出が完了しました！
            <br />
            ご協力ありがとうございました
          </h1>

          {/* 議案名・議題の問い */}
          <div className="bg-mirai-surface-grouped rounded-xl px-4 py-2">
            <p className="text-sm text-gray-800">{subject.title}</p>
          </div>

          {/* 議題の作成者（議題を出す画面では必ず出す。設計思想 2-2） */}
          {subject.author && <PlazaTopicAuthorLine author={subject.author} />}

          {/* 活用メッセージ */}
          <p className="text-sm text-gray-800 text-center">
            {isTopic
              ? "受付が終わると、すべての回答をまとめたレポートが議題のページに公開されます"
              : "いただいた声は政策検討に最大限活用します"}
          </p>
        </div>
      </div>

      {/* インタビューレポートセクション */}
      <div className="px-4 py-8">
        <div className="flex flex-col gap-9">
          {/* セクションタイトルと公開ステータス */}
          <div className="flex flex-col items-center gap-4">
            <h2 className="text-2xl font-bold text-black">
              インタビューレポート
            </h2>
            <PublicStatusSection
              sessionId={report.interview_session_id}
              initialIsPublic={report.is_public_by_user}
              note={
                isTopic
                  ? "公開を許可したレポートは、議題の受付が終わった後に公開されます"
                  : undefined
              }
            />
          </div>

          {/* レポート本体（共通コンポーネント） */}
          <ReportContent
            reportId={reportId}
            subject={subject.ref}
            summary={report.summary}
            stance={report.stance}
            role={report.role}
            sessionStartedAt={report.session_started_at}
            duration={duration}
            characterCount={characterCount}
            roleDescription={report.role_description}
            opinions={opinions}
          >
            {/* 有識者リスト登録バナー */}
            {isExpertRole && !isExpertRegistered && (
              <ExpertRegistrationSection />
            )}
          </ReportContent>
        </div>
      </div>
    </div>
  );
}
