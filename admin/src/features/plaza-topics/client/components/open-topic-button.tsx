"use client";

import { Megaphone } from "lucide-react";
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
import { openTopic } from "../../server/actions/open-topic";
import { TOPIC_AUTO_CLOSE_DAYS } from "../../shared/utils/topic-lifecycle";

type OpenTopicButtonProps = {
  topicId: string;
  title: string;
  /** 押せないとき true（理由は呼び出し側で表示する） */
  disabled?: boolean;
};

/** 議題のオープンボタン（確認ダイアログつき） */
export function OpenTopicButton({
  topicId,
  title,
  disabled = false,
}: OpenTopicButtonProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleOpen() {
    setIsSubmitting(true);
    try {
      const result = await openTopic({ id: topicId });
      if ("error" in result) {
        toast.error(result.error);
        setIsSubmitting(false);
        return;
      }
      // 成功したら、画面が更新されるまでボタンを押せないままにする（もう一度押して失敗を見せないため）
      toast.success("議題をオープンしました");
      router.refresh();
    } catch (error) {
      console.error("Open topic error:", error);
      toast.error("通信中にエラーが発生しました。もう一度お試しください");
      setIsSubmitting(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" disabled={disabled || isSubmitting}>
          <Megaphone className="h-4 w-4" />
          {isSubmitting ? "オープン中..." : "オープンする"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>議題のオープン</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>「{title}」をオープンしますか？</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  来訪者に公開され、インタビューの回答を受け付け始めます。
                </li>
                <li>
                  オープンから{TOPIC_AUTO_CLOSE_DAYS}
                  日たつと、自動でクローズします。
                </li>
                <li>オープン中の議題は1人1つです。</li>
                <li>
                  回答が1件でも始まると、議題とインタビュー設定は編集も削除もできなくなります。
                </li>
              </ul>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>キャンセル</AlertDialogCancel>
          <AlertDialogAction onClick={handleOpen} disabled={isSubmitting}>
            オープンする
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
