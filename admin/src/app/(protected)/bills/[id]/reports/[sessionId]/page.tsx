import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageAccess } from "@/features/auth/server/lib/auth-server";
import { getBillById } from "@/features/bills-edit/server/loaders/get-bill-by-id";
import { SessionDetail } from "@/features/interview-reports/server/components/session-detail";
import { getInterviewSessionDetailOfSubject } from "@/features/interview-reports/server/loaders/get-interview-session-detail";
import { canChangeReportVisibility } from "@/features/interview-reports/shared/utils/report-visibility-permission";

interface ReportDetailPageProps {
  params: Promise<{
    id: string;
    sessionId: string;
  }>;
}

export default async function ReportDetailPage({
  params,
}: ReportDetailPageProps) {
  const admin = await requirePageAccess("/bills/[id]/reports/[sessionId]");
  const { id, sessionId } = await params;
  const [bill, session] = await Promise.all([
    getBillById(id),
    // 議案の URL から、ほかの議案や議題（取り下げた議題など）の回答を開けないよう、議案の設定のセッションに限る
    getInterviewSessionDetailOfSubject({ kind: "bill", id }, sessionId),
  ]);

  if (!bill) {
    notFound();
  }

  if (!session) {
    notFound();
  }

  return (
    <div>
      <div className="mb-6">
        <Link
          href={`/bills/${id}/reports`}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          レポート一覧に戻る
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">セッション詳細</h1>
        <p className="text-gray-600 mt-1">
          議案「{bill.name}」のインタビューセッション
        </p>
      </div>

      <SessionDetail
        session={session}
        subject={{ kind: "bill", id }}
        canChangeVisibility={canChangeReportVisibility(admin.role)}
      />
    </div>
  );
}
