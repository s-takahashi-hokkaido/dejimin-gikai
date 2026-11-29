import type { Metadata } from "next";
import { siteConfig } from "@/config/site.config";
import { ReportChatLogPage } from "@/features/interview-report/server/components/report-chat-log-page";
import { getReportWithMessagesForPage } from "@/features/interview-report/server/loaders/get-report-with-messages";
import { buildChatLogMetadata } from "@/features/interview-report/shared/utils/build-public-report-metadata";
import { env } from "@/lib/env";
import { resolveDefaultOgImageUrl } from "@/lib/utils/og-image";

interface ChatLogPageProps {
  params: Promise<{
    reportId: string;
  }>;
}

export async function generateMetadata({
  params,
}: ChatLogPageProps): Promise<Metadata> {
  const { reportId } = await params;
  const data = await getReportWithMessagesForPage(reportId);
  return buildChatLogMetadata(
    data && {
      kind: data.subject.ref.kind,
      title: data.subject.title,
      author: data.subject.author,
    },
    {
      siteName: siteConfig.siteName,
      ogImageUrl: resolveDefaultOgImageUrl(env.webUrl),
    }
  );
}

export default async function ChatLogPage({ params }: ChatLogPageProps) {
  const { reportId } = await params;

  return <ReportChatLogPage reportId={reportId} />;
}
