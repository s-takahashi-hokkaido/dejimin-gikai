import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import type { ReactElement } from "react";
import { Fragment } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { LongPressSection } from "@/features/bills/client/components/bill-detail/long-press-section";
import { DifficultyInfoCard } from "@/features/bills/server/components/bill-detail/difficulty-info-card";
import { rehypeEmbedYouTube } from "./rehype-embed-youtube";
import { rehypeExternalLinks } from "./rehype-external-links";
import {
  type RehypeInjectElementOptions,
  rehypeInjectElement,
} from "./rehype-inject-element";
import { rehypeWrapSections } from "./rehype-wrap-sections";

// rehypeSanitizeのスキーマをカスタマイズ
const baseSanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a || []), "target", "rel"],
  },
};

// 議案専用の要素を差し込むときだけ、そのカスタム要素を許可する
const billSanitizeSchema = {
  ...baseSanitizeSchema,
  tagNames: [
    ...(defaultSchema.tagNames || []),
    // カスタム要素を許可
    "LongPressSection",
    "DifficultyInfoCard",
  ],
};

/** 議案詳細で差し込む要素 */
const BILL_ELEMENT_INJECTIONS: RehypeInjectElementOptions = {
  injections: [
    {
      targetH2Index: 3,
      tagName: "LongPressSection",
    },
    {
      targetH2Index: -1,
      tagName: "DifficultyInfoCard",
    },
  ],
};

const NO_INJECTIONS: RehypeInjectElementOptions = { injections: [] };

export interface ParseMarkdownOptions {
  /**
   * 議案専用の要素（LongPressSection / DifficultyInfoCard）を、決まった H2 の前に差し込むか。
   * 既定は true（議案詳細）。AIインタビュー広場の議題の本文では false にする
   */
  injectBillElements?: boolean;
}

/**
 * MarkdownテキストをReact Elementに変換
 * @param markdown - Markdown形式のテキスト
 * @param options - オプション（議案専用の要素を差し込むか）
 * @returns React Element（部分水和対応）
 */
export async function parseMarkdown(
  markdown: string,
  { injectBillElements = true }: ParseMarkdownOptions = {}
): Promise<ReactElement> {
  // Markdown → mdast（remarkGfmでテーブル等のGFM拡張を解釈し、
  // remarkBreaksでソフト改行をbreak nodeに変換）
  const remarkProcessor = unified()
    .use(remarkParse)
    // 「1~2」のような範囲表記が取り消し線にならないよう ~ 1つの記法は無効化
    .use(remarkGfm, { singleTilde: false })
    .use(remarkBreaks);
  const parsed = remarkProcessor.parse(markdown);
  const mdast = (await remarkProcessor.run(parsed)) as typeof parsed;

  // mdast → hast（rehypeプラグイン適用）
  const hast = await unified()
    .use(remarkRehype)
    .use(rehypeWrapSections)
    .use(
      rehypeInjectElement,
      injectBillElements ? BILL_ELEMENT_INJECTIONS : NO_INJECTIONS
    )
    .use(
      rehypeSanitize,
      injectBillElements ? billSanitizeSchema : baseSanitizeSchema
    )
    .use(rehypeExternalLinks)
    .use(rehypeEmbedYouTube)
    .run(mdast);

  // hast → React Element（部分水和）
  return toJsxRuntime(hast, {
    Fragment,
    jsx,
    jsxs,
    components: {
      LongPressSection, // Client Componentとして水和
      DifficultyInfoCard, // Client Componentとして水和
    },
  });
}
