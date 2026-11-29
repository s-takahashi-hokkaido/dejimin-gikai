"use client";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { ArrowRight, FileText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RestartInterviewButton } from "@/features/interview-session/client/components/restart-interview-button";
import type { LatestInterviewSession } from "@/features/interview-session/server/loaders/get-latest-interview-session";
import {
  getInterviewReportCompleteLink,
  getSubjectInterviewChatLink,
} from "@/features/interview-config/shared/utils/interview-links";
import { InterviewConsentModal } from "./interview-consent-modal";

interface InterviewActionButtonsProps {
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
}

export function InterviewActionButtons({
  subject,
  sessionInfo,
  previewToken,
}: InterviewActionButtonsProps) {
  const [showConsentModal, setShowConsentModal] = useState(false);
  const isActive = sessionInfo?.status === "active";
  const isCompleted = sessionInfo?.status === "completed";

  // 完了済みでレポートがある場合
  if (isCompleted && sessionInfo?.reportId) {
    return (
      <>
        <Button
          asChild
          className="w-full bg-mirai-gradient text-black border border-black rounded-[100px] h-[48px] px-6 font-bold text-[15px] hover:opacity-90 transition-opacity flex items-center justify-center gap-4"
        >
          <Link href={getInterviewReportCompleteLink(sessionInfo.reportId)}>
            <FileText className="size-5" />
            <span>インタビューレポートを確認する</span>
            <ArrowRight className="size-5" />
          </Link>
        </Button>
        <RestartInterviewButton
          sessionId={sessionInfo.id}
          subject={subject}
          previewToken={previewToken}
        />
      </>
    );
  }

  // 進行中の場合は直接遷移
  if (isActive) {
    const chatLink = getSubjectInterviewChatLink(subject, previewToken);

    return (
      <>
        <Button
          asChild
          className="w-full bg-mirai-gradient text-black border border-black rounded-[100px] h-[48px] px-6 font-bold text-[15px] hover:opacity-90 transition-opacity flex items-center justify-center gap-4"
        >
          <Link href={chatLink}>
            <Image
              src="/icons/messages-square-icon.svg"
              alt=""
              width={24}
              height={24}
              className="object-contain"
            />
            <span>AIインタビューを再開する</span>
            <ArrowRight className="size-5" />
          </Link>
        </Button>
        <RestartInterviewButton
          sessionId={sessionInfo.id}
          subject={subject}
          previewToken={previewToken}
        />
      </>
    );
  }

  // 新規の場合はモーダルを表示
  return (
    <>
      <Button
        onClick={() => setShowConsentModal(true)}
        className="w-full bg-mirai-gradient text-black border border-black rounded-[100px] h-[48px] px-6 font-bold text-[15px] hover:opacity-90 transition-opacity flex items-center justify-center gap-4"
      >
        <Image
          src="/icons/messages-square-icon.svg"
          alt=""
          width={24}
          height={24}
          className="object-contain"
        />
        <span>AIインタビューをはじめる</span>
        <ArrowRight className="size-5" />
      </Button>

      <InterviewConsentModal
        open={showConsentModal}
        onOpenChange={setShowConsentModal}
        subject={subject}
        previewToken={previewToken}
      />
    </>
  );
}
