import "server-only";

import { siteConfig } from "@/config/site.config";
import { BillShareButtonsClient } from "@/features/bills/client/components/share/bill-share-buttons-client";
import { getOrigin } from "@/lib/utils/url";
import type { PlazaTopicDetail } from "../../shared/types/plaza-topic";
import { buildPlazaTopicShare } from "../../shared/utils/build-plaza-topic-share";

/**
 * 議題詳細の「議題を共有する」と「問題を報告する」
 *
 * 共有のモーダルと問題の報告（外部のフォーム）は、議案詳細と同じものを使う。
 * 問題の報告は、運営者による取り下げ（P11）のきっかけを来訪者から受け取る窓口になる。
 * 議題には共有用の画像が無いので、モーダルにサムネイルは出さない（SNS のカードはメタデータの既定の画像）。
 */
export async function PlazaTopicShareButtons({
  topic,
}: {
  topic: PlazaTopicDetail;
}) {
  const { shareUrl, shareMessage } = buildPlazaTopicShare(topic, {
    origin: await getOrigin(),
    hashtag: siteConfig.twitterHashtag,
  });

  return (
    <BillShareButtonsClient
      shareMessage={shareMessage}
      shareUrl={shareUrl}
      thumbnailUrl={null}
      shareLabel="議題を共有する"
      shareLead="シェアして、いろいろな立場の人に問いを届けよう"
    />
  );
}
