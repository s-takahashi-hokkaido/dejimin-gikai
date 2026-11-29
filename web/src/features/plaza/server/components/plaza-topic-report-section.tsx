import "server-only";

import { FileText } from "lucide-react";

/** レポートの位置へのリンクに使うアンカー */
export const PLAZA_TOPIC_REPORT_ANCHOR = "report";

/**
 * クローズ済みの議題の、レポートを出す位置（機能設計 §4-2・§4-7）
 *
 * P6 では位置だけを用意する。レポートの中身（作成者・実施期間・回答数・回答数不足の帯・
 * 「回答なし」「作成中」の表示と、全体サマリの本文）は P10 で入れる。
 */
export function PlazaTopicReportSection() {
  return (
    <section
      id={PLAZA_TOPIC_REPORT_ANCHOR}
      aria-labelledby="plaza-topic-report-heading"
      className="my-8 flex scroll-mt-28 flex-col gap-3 rounded-2xl bg-white px-4 py-8 md:px-6"
    >
      <h2
        id="plaza-topic-report-heading"
        className="flex items-center gap-2 text-xl font-bold"
      >
        <FileText className="h-5 w-5 shrink-0" aria-hidden />
        レポート
      </h2>
      <p className="text-sm leading-relaxed text-mirai-text-secondary">
        この議題の受付は終了しました。回答をまとめたレポートは、ここに公開されます。
      </p>
    </section>
  );
}
