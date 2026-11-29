import { PlazaTopicInterviewChatPage } from "@/features/plaza/server/components/plaza-topic-interview-chat-page";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza/server/utils/plaza-flag";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ topicId: string }>;
};

export default async function PlazaTopicInterviewChatRoute({ params }: Props) {
  notFoundUnlessPlazaEnabled();
  const { topicId } = await params;
  return <PlazaTopicInterviewChatPage topicId={topicId} />;
}
