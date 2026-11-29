import "server-only";

import { ArrowLeft, CircleSlash } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";

/**
 * 受付を終えた議題のインタビューのチャットを開いたときの表示（P7）
 *
 * クローズ後に古いリンクやブックマークから開いた場合と、開こうとした間にクローズされた場合に出す。
 */
export function PlazaTopicInterviewClosedView({
  topicId,
}: {
  topicId: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-4 pt-24 md:pt-12">
      <div className="flex flex-col items-center gap-4">
        <div className="w-16 h-16 bg-mirai-surface-grouped rounded-full flex items-center justify-center">
          <CircleSlash className="w-9 h-9 text-mirai-text-muted" aria-hidden />
        </div>
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-xl font-bold text-mirai-text">
            この議題の回答の受付は終了しました
          </h1>
          <p className="text-mirai-text-secondary text-center max-w-sm">
            受付が終わった議題には回答できません。回答をまとめたレポートは、議題のページに公開されます。
          </p>
        </div>
      </div>

      <Button
        asChild
        variant="outline"
        className="flex items-center gap-2 border-black rounded-[100px] font-bold"
      >
        <Link href={getSubjectDetailLink({ kind: "topic", id: topicId })}>
          <ArrowLeft className="w-4 h-4" />
          議題に戻る
        </Link>
      </Button>
    </div>
  );
}
