"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getSubjectInterviewLPLink } from "@/features/interview-config/shared/utils/interview-links";
import { extractInterviewSubjectFromPath } from "@/lib/page-layout-utils";

export function InterviewHeaderActions() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const handleSaveAndExit = () => {
    const isPreview = pathname.startsWith("/preview");
    // 議案・議題のインタビューの説明ページ（LP）に戻る
    const subject = extractInterviewSubjectFromPath(pathname);
    const previewToken = isPreview
      ? searchParams.get("token") || undefined
      : undefined;

    if (subject) {
      router.push(getSubjectInterviewLPLink(subject, previewToken));
    } else {
      router.push("/");
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={handleSaveAndExit}>
      保存して中断
    </Button>
  );
}
