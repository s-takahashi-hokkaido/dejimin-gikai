import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getSubjectInterviewLPLink } from "@/features/interview-config/shared/utils/interview-links";

/**
 * 議題のインタビューの開始ボタン
 *
 * 遷移先はインタビューの入口（`/plaza/[topicId]/interview`。P7 で作る）。
 * 見た目は議案のインタビューの案内（InterviewLandingSection）の開始ボタンにそろえる。
 * 受付中かどうかは呼び出し側で確かめる（クローズ済みの議題では出さない）。
 */
export function PlazaTopicStartButton({ topicId }: { topicId: string }) {
  return (
    <Button
      asChild
      className="h-[42px] w-full max-w-[280px] gap-1 rounded-3xl border border-black bg-mirai-gradient px-5 text-sm font-bold text-black transition-opacity hover:opacity-90"
    >
      <Link href={getSubjectInterviewLPLink({ kind: "topic", id: topicId })}>
        <span>AIインタビューに答える</span>
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Button>
  );
}
