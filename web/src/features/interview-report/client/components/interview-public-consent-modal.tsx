"use client";

import type { InterviewSubjectKind } from "@dejimin-gikai/shared/interview-subject";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { publicConsentTexts } from "@/features/interview-config/shared/utils/interview-consent-texts";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface InterviewPublicConsentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (isPublic: boolean) => void;
  isSubmitting: boolean;
  /** インタビューの対象の種類。議題では、公開が受付終了後になることなどを示す。省略すると議案 */
  subjectKind?: InterviewSubjectKind;
}

function CheckListItem({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Image
        src="/icons/check-circle.svg"
        alt=""
        width={20}
        height={20}
        className="flex-shrink-0 mt-1"
      />
      <p className="text-sm font-medium leading-relaxed">{children}</p>
    </div>
  );
}

export function InterviewPublicConsentModal({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
  subjectKind = "bill",
}: InterviewPublicConsentModalProps) {
  const { checkItems, privateNote } = publicConsentTexts(subjectKind, {
    siteName: siteConfig.siteName,
    managingParty: siteConfig.managingParty,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md py-9">
        <DialogHeader>
          <p className="text-center text-primary-accent font-bold">
            あと少しです！
          </p>
          <DialogTitle className="text-[22px] font-bold text-center">
            公開設定
          </DialogTitle>
          <div className="h-[1px] bg-mirai-gradient mt-4" />
        </DialogHeader>

        <div className="space-y-6 mt-6">
          <h3 className="text-lg font-bold text-primary-accent text-center leading-relaxed">
            インタビュー内容の公開を
            <br />
            許可しますか
          </h3>

          <div className="space-y-4">
            {checkItems.map((item) => (
              <CheckListItem key={item}>{item}</CheckListItem>
            ))}
          </div>

          <p className="text-sm text-black">{privateNote}</p>
        </div>

        <div className="space-y-3 mt-6">
          <Button
            onClick={() => onSubmit(true)}
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? "送信中..." : "公開を許可して提出する"}
            {!isSubmitting && <ArrowRight className="ml-2 size-5" />}
          </Button>
          <Button
            variant="ghost"
            onClick={() => onSubmit(false)}
            disabled={isSubmitting}
            className="w-full text-gray-500"
          >
            非公開で提出する
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
