import "server-only";

import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import { PlazaTopicAuthorLine } from "@/features/plaza/client/components/plaza-topic-author-line";
import { ReportContent } from "../../shared/components/report-content";
import { parseOpinions } from "../../shared/utils/format-utils";
import { calculateDuration } from "../../shared/utils/report-utils";
import { getPublicReportById } from "../loaders/get-public-report-by-id";

interface PublicReportPageProps {
  reportId: string;
}

/**
 * 個別レポート（回答者1人ごと）の公開ページ（/report/[reportId]）
 *
 * 議案のレポートと、AIインタビュー広場の議題のレポート（クローズ後に公開したもの。K6）を出す。
 * 議題のときは、議題のタイトルと作成者を見出しに出す（設計思想 2-2）。賛否は持たない（D3 §5-1）。
 */
export async function PublicReportPage({ reportId }: PublicReportPageProps) {
  const data = await getPublicReportById(reportId);

  if (!data) {
    notFound();
  }

  const { subject } = data;
  const opinions = parseOpinions(data.opinions);
  const duration = calculateDuration(
    data.session_started_at,
    data.session_completed_at
  );

  return (
    <div className="min-h-dvh bg-mirai-surface">
      {/* 法案サムネイル画像（議題には無い） */}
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
      {/* 議題はサムネイルを持たないので、固定のヘッダーに重ならないよう上を空ける（議案はこれまでどおり） */}
      <div
        className={
          subject.ref.kind === "topic"
            ? "px-4 pt-24 pb-4 md:pt-8"
            : "px-4 pt-8 pb-4"
        }
      >
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-2xl font-bold text-center text-gray-800">
            インタビューレポート
          </h1>
          <Link
            href={getSubjectDetailLink(subject.ref)}
            className="text-sm text-black underline"
          >
            {subject.title}
          </Link>
          {subject.author && <PlazaTopicAuthorLine author={subject.author} />}
        </div>
      </div>

      {/* レポート本体（共通コンポーネント） */}
      <div className="px-4 py-8">
        <ReportContent
          reportId={reportId}
          subject={subject.ref}
          summary={data.summary}
          stance={subject.ref.kind === "topic" ? null : data.stance}
          role={data.role}
          sessionStartedAt={data.session_started_at}
          duration={duration}
          characterCount={data.characterCount}
          roleDescription={data.role_description}
          opinions={opinions}
        />
      </div>
    </div>
  );
}
