import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { Undo2 } from "lucide-react";
import Link from "next/link";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";

interface BackToSubjectButtonProps {
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
}

/** インタビューの対象（議案の記事・議題）に戻るボタン */
export function BackToSubjectButton({ subject }: BackToSubjectButtonProps) {
  return (
    <Link
      href={getSubjectDetailLink(subject)}
      className="flex items-center justify-center gap-2.5 px-6 py-3 border border-gray-800 rounded-full bg-white"
    >
      <Undo2 className="w-5 h-5 text-gray-800" />
      <span className="text-base font-bold text-gray-800">
        {subject.kind === "topic" ? "議題に戻る" : "議案の記事に戻る"}
      </span>
    </Link>
  );
}
