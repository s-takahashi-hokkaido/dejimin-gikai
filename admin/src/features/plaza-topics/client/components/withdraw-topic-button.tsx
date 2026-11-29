"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { type MouseEvent, useId, useState } from "react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TopicStatus } from "../../shared/types/plaza-topic";
import { TOPIC_WITHDRAWAL_REASON_MAX_LENGTH } from "../../shared/utils/topic-withdrawal";
import { withdrawTopic } from "../../server/actions/withdraw-topic";

type WithdrawTopicButtonProps = {
  topicId: string;
  title: string;
  /** オープン中なら、取り下げと同時にクローズすることを示す */
  status: Extract<TopicStatus, "open" | "closed">;
};

/**
 * 運営者が議題を取り下げるボタン（理由の入力と確認ダイアログつき。P11）
 *
 * 取り下げは取り消せないので、来訪者の画面から消えること・取り消せないこと・理由が残ることを必ず示す。
 * 理由が空のうちは取り下げられない（Server Action でも確かめる）。
 * 失敗したときは、書いた理由を見直して押し直せるよう、ダイアログを開いたままにする。
 */
export function WithdrawTopicButton({
  topicId,
  title,
  status,
}: WithdrawTopicButtonProps) {
  const router = useRouter();
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canSubmit = reason.trim() !== "" && !isSubmitting;

  async function handleWithdraw(event: MouseEvent<HTMLButtonElement>) {
    // 押した時点で閉じず、結果を待ってから閉じる
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const result = await withdrawTopic({ id: topicId, reason });
      if ("error" in result) {
        toast.error(result.error);
        setIsSubmitting(false);
        return;
      }
      // 成功したら、画面が更新されるまでボタンを押せないままにする（もう一度押して失敗を見せないため）
      toast.success("議題を取り下げました");
      setOpen(false);
      router.refresh();
    } catch (error) {
      console.error("Withdraw topic error:", error);
      toast.error("通信中にエラーが発生しました。もう一度お試しください");
      setIsSubmitting(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // 送っている間は閉じさせない
        if (!isSubmitting) {
          setOpen(next);
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={isSubmitting}
          className="text-red-600 hover:bg-red-50 hover:text-red-800"
        >
          <Ban className="h-4 w-4" />
          {isSubmitting ? "取り下げ中..." : "取り下げる"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>議題の取り下げ</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>「{title}」を取り下げますか？</p>
              <ul className="list-disc space-y-1 pl-5">
                <li className="font-semibold text-gray-900">
                  取り下げは取り消せません。
                </li>
                <li>
                  来訪者の画面（一覧・議題詳細・レポート・個別レポート・検索）から、議題とレポートが見えなくなります。
                </li>
                {status === "open" && (
                  <li>
                    オープン中なので、同時にクローズして回答の受付を終えます。レポートは作成しません。作成者は次の議題をオープンできるようになります。
                  </li>
                )}
                <li>
                  理由は、作成者を含む管理画面の利用者に表示され、変更履歴にも実行者と一緒に残ります。
                </li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor={reasonId}>取り下げの理由（必須）</Label>
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={TOPIC_WITHDRAWAL_REASON_MAX_LENGTH}
            rows={4}
            placeholder="例: 個人を特定できる内容が含まれていたため"
            disabled={isSubmitting}
          />
          <p className="text-right text-xs text-gray-500">
            {reason.length} / {TOPIC_WITHDRAWAL_REASON_MAX_LENGTH}
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>
            キャンセル
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleWithdraw}
            disabled={!canSubmit}
            className="bg-red-600 hover:bg-red-700"
          >
            {isSubmitting ? "取り下げ中..." : "取り下げる"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
