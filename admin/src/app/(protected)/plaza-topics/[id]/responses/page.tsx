import { requirePageAccess } from "@/features/auth/server/lib/auth-server";
import { TopicResponsesPage } from "@/features/plaza-topics/server/components/topic-responses-page";
import { notFoundUnlessPlazaEnabled } from "@/features/plaza-topics/server/lib/plaza-access";

interface TopicResponsesRouteProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}

export default async function TopicResponsesRoute({
  params,
  searchParams,
}: TopicResponsesRouteProps) {
  notFoundUnlessPlazaEnabled();
  const admin = await requirePageAccess("/plaza-topics/[id]/responses");
  const { id } = await params;
  const { page } = await searchParams;
  const currentPage = Math.max(1, Number(page) || 1);
  return <TopicResponsesPage actor={admin} topicId={id} page={currentPage} />;
}
