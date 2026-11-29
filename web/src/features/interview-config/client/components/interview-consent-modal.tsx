"use client";

import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { siteConfig } from "@/config/site.config";
import { interviewConsentItems } from "@/features/interview-config/shared/utils/interview-consent-texts";
import { getSubjectInterviewChatLink } from "@/features/interview-config/shared/utils/interview-links";

interface InterviewConsentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** インタビューの対象（議案か議題か）。同意事項の文面と遷移先が変わる */
  subject: InterviewSubjectRef;
  previewToken?: string;
}

export function InterviewConsentModal({
  open,
  onOpenChange,
  subject,
  previewToken,
}: InterviewConsentModalProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const consentItems = interviewConsentItems(subject.kind, {
    councilName: siteConfig.councilName,
  });

  const handleAgree = () => {
    setIsLoading(true);
    const destination = getSubjectInterviewChatLink(subject, previewToken);
    router.push(destination);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-6">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-primary text-center">
            AIインタビュー同意事項
          </DialogTitle>
          <div className="h-[1px] bg-mirai-gradient mt-4" />
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <p className="text-sm font-bold leading-[22px]">
            氏名・住所・連絡先など、ご自身や他人を特定できる情報は入力しないでください。
          </p>

          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-700">
            {consentItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <p className="text-sm leading-relaxed text-gray-700">
            詳しくは
            <Link
              href="/terms"
              target="_blank"
              className="underline underline-offset-2"
            >
              利用規約
            </Link>
            と
            <Link
              href="/privacy"
              target="_blank"
              className="underline underline-offset-2"
            >
              プライバシーポリシー
            </Link>
            をご覧ください。
          </p>
        </div>

        <div className="space-y-3 mt-6">
          <Button onClick={handleAgree} disabled={isLoading} className="w-full">
            {isLoading ? (
              <>
                <Loader2 className="mr-2 size-5 animate-spin" />
                処理中...
              </>
            ) : (
              <>
                同意してはじめる
                <ArrowRight className="ml-2 size-5" />
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
            className="w-full"
          >
            同意せずに戻る
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
