import type { Metadata } from "next";
import { PublicReportPage } from "@/features/interview-report/server/components/public-report-page";
import { getPublicReportById } from "@/features/interview-report/server/loaders/get-public-report-by-id";
import { buildPublicReportMetadata } from "@/features/interview-report/shared/utils/build-public-report-metadata";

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
  return buildPublicReportMetadata(
    data && {
      subject: {
        kind: data.subject.ref.kind,
        title: data.subject.title,
        author: data.subject.author,
      },
      stance: data.stance,
      summary: data.summary,
    }
  );
}

export default async function PublicReportRoute({
  params,
}: PublicReportRouteProps) {
  const { reportId } = await params;
  return <PublicReportPage reportId={reportId} />;
}
