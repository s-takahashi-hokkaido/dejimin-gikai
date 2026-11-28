import { requirePageAccess } from "@/features/auth/server/lib/auth-server";
import { TopicResponseDetailPage } from "@/features/plaza-topics/server/components/topic-response-detail-page";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza-topics/server/lib/plaza-access";

interface TopicResponseDetailRouteProps {
  params: Promise<{ id: string; sessionId: string }>;
}

export default async function TopicResponseDetailRoute({
  params,
}: TopicResponseDetailRouteProps) {
  notFoundUnlessPlazaEnabled();
  const admin = await requirePageAccess(
    "/plaza-topics/[id]/responses/[sessionId]"
  );
  const { id, sessionId } = await params;
  return (
    <TopicResponseDetailPage actor={admin} topicId={id} sessionId={sessionId} />
  );
}
