import type { Metadata } from "next";
import { siteConfig } from "@/config/site.config";
import { PlazaTopicInterviewLPPage } from "@/features/plaza/server/components/plaza-topic-interview-lp-page";
import { getPlazaTopicDetail } from "@/features/plaza/server/loaders/get-plaza-topic-detail";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza/server/utils/plaza-flag";
import { buildPlazaTopicInterviewMetadata } from "@/features/plaza/shared/utils/build-plaza-topic-metadata";
import { env } from "@/lib/env";
import { resolveDefaultOgImageUrl } from "@/lib/utils/og-image";

type Props = {
  params: Promise<{ topicId: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // フラグがオフの間は、メタデータのためにも議題を読まない
  notFoundUnlessPlazaEnabled();
  const { topicId } = await params;
  return buildPlazaTopicInterviewMetadata(await getPlazaTopicDetail(topicId), {
    siteName: siteConfig.siteName,
    ogImageUrl: resolveDefaultOgImageUrl(env.webUrl),
  });
}

export default async function PlazaTopicInterviewPage({ params }: Props) {
  notFoundUnlessPlazaEnabled();
  const { topicId } = await params;
  return <PlazaTopicInterviewLPPage topicId={topicId} />;
}
