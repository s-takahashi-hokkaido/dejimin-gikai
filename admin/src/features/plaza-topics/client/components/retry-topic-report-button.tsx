"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { retryTopicReport } from "../../server/actions/retry-topic-report";

type RetryTopicReportButtonProps = {
  topicId: string;
  title: string;
};

/** 失敗したレポートの再実行ボタン（運営者だけに出す。確認ダイアログつき） */
export function RetryTopicReportButton({
  topicId,
  title,
}: RetryTopicReportButtonProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleRetry() {
    setIsSubmitting(true);
    try {
      const result = await retryTopicReport({ id: topicId });
      if ("error" in result) {
        toast.error(result.error);
        setIsSubmitting(false);
        return;
      }
      toast.success("レポートの作成を始めました");
      router.refresh();
    } catch (error) {
      console.error("Retry topic report error:", error);
      toast.error("通信中にエラーが発生しました。もう一度お試しください");
      setIsSubmitting(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={isSubmitting}>
          <RotateCcw className="h-4 w-4" />
          {isSubmitting ? "開始中..." : "レポートを再実行"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>レポートの再実行</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>「{title}」のレポートを、もう一度作成しますか？</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  クローズした時点で完了していた回答から、論点分析をやり直します。数分かかります。
                </li>
                <li>完了したレポートは、そのまま来訪者に公開されます。</li>
                <li>失敗しても、自動では作り直しません。</li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>キャンセル</AlertDialogCancel>
          <AlertDialogAction onClick={handleRetry} disabled={isSubmitting}>
            再実行する
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
