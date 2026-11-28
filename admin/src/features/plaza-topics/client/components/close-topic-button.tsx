"use client";

import { Lock } from "lucide-react";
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
import { closeTopic } from "../../server/actions/close-topic";

type CloseTopicButtonProps = {
  topicId: string;
  title: string;
};

/**
 * 議題のクローズボタン（確認ダイアログつき）
 *
 * クローズは取り消せないので、「再オープンできない」「レポートが自動で公開される」を必ず示す（機能設計 §3）。
 */
export function CloseTopicButton({ topicId, title }: CloseTopicButtonProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleClose() {
    setIsSubmitting(true);
    try {
      const result = await closeTopic({ id: topicId });
      if ("error" in result) {
        toast.error(result.error);
        setIsSubmitting(false);
        return;
      }
      // 成功したら、画面が更新されるまでボタンを押せないままにする（もう一度押して失敗を見せないため）
      toast.success("議題をクローズしました");
      router.refresh();
    } catch (error) {
      console.error("Close topic error:", error);
      toast.error("通信中にエラーが発生しました。もう一度お試しください");
      setIsSubmitting(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={isSubmitting}>
          <Lock className="h-4 w-4" />
          {isSubmitting ? "クローズ中..." : "クローズする"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>議題のクローズ</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>「{title}」をクローズしますか？</p>
              <ul className="list-disc space-y-1 pl-5">
                <li className="font-semibold text-gray-900">
                  クローズすると、再オープンはできません。
                </li>
                <li>インタビューの回答の受付を終えます。</li>
                <li>
                  寄せられた回答から、レポートを自動で作成して公開します。作成者もレポートを編集・非公開にはできません。
                </li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>キャンセル</AlertDialogCancel>
          <AlertDialogAction onClick={handleClose} disabled={isSubmitting}>
            クローズする
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
