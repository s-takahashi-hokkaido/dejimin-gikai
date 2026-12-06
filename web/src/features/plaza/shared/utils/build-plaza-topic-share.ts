import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import type { PlazaTopicAuthor } from "../types/plaza-topic";
import { formatPlazaTopicAuthor } from "./format-plaza-topic-author";

/** 議題を SNS で共有するときの URL と文面 */
export type PlazaTopicShare = {
  shareUrl: string;
  shareMessage: string;
};

/**
 * 議題詳細を共有するときの URL と文面を作る
 *
 * 文面には作成者を必ず入れる（共有された先でも、誰の問いかが分かるように。設計思想 2-2）。
 * 形はメタデータの説明（「名前（会派）が出した問い「…」」）とそろえる。
 *
 * @param origin サイトのオリジン（例: https://example.com）。末尾の / は付けない
 * @param hashtag `#` を除いたハッシュタグ（`siteConfig.twitterHashtag`）。空なら付けない
 */
export function buildPlazaTopicShare(
  topic: { id: string; title: string; author: PlazaTopicAuthor },
  { origin, hashtag }: { origin: string; hashtag: string }
): PlazaTopicShare {
  const message = `${formatPlazaTopicAuthor(topic.author)}が出した問い「${topic.title}」`;
  return {
    shareUrl: `${origin}${getSubjectDetailLink({ kind: "topic", id: topic.id })}`,
    shareMessage: hashtag ? `${message} #${hashtag}` : message,
  };
}
