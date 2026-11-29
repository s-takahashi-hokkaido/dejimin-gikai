import type { Metadata } from "next";
import { PublicReportPage } from "@/features/interview-report/server/components/public-report-page";
import { getPublicReportById } from "@/features/interview-report/server/loaders/get-public-report-by-id";

interface PublicReportRouteProps {
  params: Promise<{
    reportId: string;
  }>;
}

export async function generateMetadata({
  params,
}: PublicReportRouteProps): Promise<Metadata> {
  const { reportId } = await params;
  const data = await getPublicReportById(reportId);

  if (!data) {
    return { title: "インタビューレポート" };
  }

  const subjectTitle =
    data.subject.title || (data.subject.ref.kind === "bill" ? "法案" : "議題");
  // 議題のレポートは賛否を持たない（D3 §5-1）
  const stanceText =
    data.subject.ref.kind === "topic"
      ? "意見"
      : data.stance === "for"
        ? "期待"
        : data.stance === "against"
          ? "懸念"
          : "意見";

  return {
    title: `${stanceText} - ${subjectTitle} インタビューレポート`,
    description: data.summary || `${subjectTitle}に対するインタビューレポート`,
  };
}

export default async function PublicReportRoute({
  params,
}: PublicReportRouteProps) {
  const { reportId } = await params;
  return <PublicReportPage reportId={reportId} />;
}
