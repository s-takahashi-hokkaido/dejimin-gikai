import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LongPressSection } from "@/features/bills/client/components/bill-detail/long-press-section";
import { DifficultyInfoCard } from "@/features/bills/server/components/bill-detail/difficulty-info-card";
import { type ParseMarkdownOptions, parseMarkdown } from "./index";

async function renderHtml(
  markdown: string,
  options?: ParseMarkdownOptions
): Promise<string> {
  return renderToStaticMarkup(await parseMarkdown(markdown, options));
}

/**
 * React Element の木を前から順にたどり、要素の型（タグ名かコンポーネント）を並べる
 *
 * DifficultyInfoCard は async の Server Component で、renderToStaticMarkup では描画できないため、
 * 差し込みの有無は描画せずに木の中身で確かめる。
 */
function collectElementTypes(node: ReactNode): unknown[] {
  if (Array.isArray(node)) {
    return node.flatMap(collectElementTypes);
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) {
    return [];
  }
  return [node.type, ...collectElementTypes(node.props.children)];
}

/** H2 が4つある本文。議案詳細では3番目と最後の H2 の前に要素が入る */
const FOUR_SECTIONS_MARKDOWN = [
  "## 一つ目",
  "本文1",
  "## 二つ目",
  "本文2",
  "## 三つ目",
  "本文3",
  "## 四つ目",
  "本文4",
].join("\n\n");

/** 議題の本文として描画する（議案専用の要素を差し込まない） */
function renderTopicHtml(markdown: string): Promise<string> {
  return renderHtml(markdown, { injectBillElements: false });
}

describe("parseMarkdown", () => {
  it("should not allow malicious iframe elements", async () => {
    const markdown = `<iframe src="https://malicious.com/evil" onload="alert('XSS')"></iframe>

https://www.youtube.com/watch?v=safe123`;

    const html = await renderHtml(markdown);

    // 悪意のあるiframeは削除され、YouTube埋め込みだけが残ることを確認
    expect(html).not.toContain("malicious.com");
    expect(html).not.toContain("onload");
    expect(html).toContain('src="https://www.youtube.com/embed/safe123"');
  });

  describe("GFMテーブル", () => {
    const tableMarkdown = `次の例外を加える。

| 号 | 対象 | 範囲 |
|---|---|---|
| 1号 | 6歳に達する日以後の最初の3月31日までの間にある子ども | 全ての医療 |
| 2号 | その翌日以後、12歳に達する日以後の最初の3月31日までの間にある子ども | 入院又は指定訪問看護に係る医療費の助成を受けるときに限る |`;

    it("テーブルがtable/thead/tbody/th/tdとして描画される", async () => {
      const html = await renderHtml(tableMarkdown);

      expect(html).toContain("<table>");
      expect(html).toContain("<thead>");
      expect(html).toContain("<tbody>");
      expect(html).toContain("<th>号</th>");
      expect(html).toContain("<td>1号</td>");
      // 記法の文字がそのまま表示されない
      expect(html).not.toContain("|---|");
    });

    it("ヘッダー1行・データ2行になる", async () => {
      const html = await renderHtml(tableMarkdown);

      expect(html.match(/<tr>/g)).toHaveLength(3);
      expect(html.match(/<th>/g)).toHaveLength(3);
    });

    it("テーブル前後の通常テキストは段落のまま残る", async () => {
      const html = await renderHtml(`前の文\n\n${tableMarkdown}\n\n後の文`);

      expect(html).toContain("<p>前の文</p>");
      expect(html).toContain("<p>後の文</p>");
    });

    it("列の寄せ指定（:---:）はtext-alignとして保持される", async () => {
      const html = await renderHtml(
        `| 款 | 金額 |\n|:---:|---:|\n| 市税 | 3,987億円 |`
      );

      expect(html).toContain('<th style="text-align:center">款</th>');
      expect(html).toContain('<th style="text-align:right">金額</th>');
    });
  });

  it("~ 1つの範囲表記は取り消し線にならない", async () => {
    const html = await renderHtml("予算は10~20億円、30~40億円");

    expect(html).not.toContain("<del>");
    expect(html).toContain("10~20億円");
  });

  describe("YouTube埋め込み（GFMの自動リンク化との併用）", () => {
    it("文中のYouTube URLは埋め込まず、前後の文章を消さない", async () => {
      const html = await renderHtml(
        "動画はこちら https://www.youtube.com/watch?v=abc123 をご覧ください。"
      );

      expect(html).not.toContain("<iframe");
      expect(html).toContain("動画はこちら");
      expect(html).toContain("をご覧ください。");
    });
  });

  describe("議案専用の要素の差し込み", () => {
    it("既定では、3番目の H2 の前に LongPressSection、最後の H2 の前に DifficultyInfoCard を差し込む", async () => {
      const types = collectElementTypes(
        await parseMarkdown(FOUR_SECTIONS_MARKDOWN)
      );
      const h2Positions = types.flatMap((type, index) =>
        type === "h2" ? [index] : []
      );

      expect(h2Positions).toHaveLength(4);
      const longPress = types.indexOf(LongPressSection);
      const difficulty = types.indexOf(DifficultyInfoCard);
      expect(longPress).toBeGreaterThan(h2Positions[1]);
      expect(longPress).toBeLessThan(h2Positions[2]);
      expect(difficulty).toBeGreaterThan(h2Positions[2]);
      expect(difficulty).toBeLessThan(h2Positions[3]);
    });

    it("injectBillElements: false なら、どちらも差し込まない", async () => {
      const types = collectElementTypes(
        await parseMarkdown(FOUR_SECTIONS_MARKDOWN, {
          injectBillElements: false,
        })
      );

      expect(types).not.toContain(LongPressSection);
      expect(types).not.toContain(DifficultyInfoCard);
      expect(types.filter((type) => type === "h2")).toHaveLength(4);
    });

    it("injectBillElements: false でも、H2 ごとに section で囲む（議案詳細と同じ見た目にする）", async () => {
      const html = await renderTopicHtml(FOUR_SECTIONS_MARKDOWN);

      // 要素の間の改行（空白だけの文字ノード）は見た目に関係しないので詰めて比べる
      expect(html.replace(/>\s+</g, "><")).toBe(
        [
          "<h2>一つ目</h2><section><p>本文1</p></section>",
          "<h2>二つ目</h2><section><p>本文2</p></section>",
          "<h2>三つ目</h2><section><p>本文3</p></section>",
          "<h2>四つ目</h2><section><p>本文4</p></section>",
        ].join("")
      );
    });

    it("本文にカスタム要素のタグを書いても、議案専用の要素にならない", async () => {
      const markdown = [
        "## 見出し",
        "<LongPressSection></LongPressSection>",
        "<DifficultyInfoCard />",
        "本文",
      ].join("\n\n");

      const types = collectElementTypes(
        await parseMarkdown(markdown, { injectBillElements: false })
      );

      expect(types).not.toContain(LongPressSection);
      expect(types).not.toContain(DifficultyInfoCard);
      expect(await renderTopicHtml(markdown)).not.toMatch(
        /LongPressSection|DifficultyInfoCard/i
      );
    });
  });

  describe("議題の本文（injectBillElements: false）", () => {
    it("見出し・箇条書き・表・外部リンク・YouTube を、議案と同じ要素で描画する", async () => {
      const html = await renderTopicHtml(
        [
          "## 論点",
          "- 一つ目\n- 二つ目",
          "| 項目 | 内容 |\n|---|---|\n| 期間 | 30日 |",
          "[札幌市](https://www.city.sapporo.jp/)",
          "https://www.youtube.com/watch?v=abc123",
        ].join("\n\n")
      );

      expect(html).toContain("<h2>論点</h2>");
      expect(html).toContain("<ul>");
      expect(html).toContain("<table>");
      expect(html).toContain(
        '<a href="https://www.city.sapporo.jp/" target="_blank" rel="noopener noreferrer">札幌市</a>'
      );
      expect(html).toContain('class="youtube-embed"');
      expect(html).toContain('src="https://www.youtube.com/embed/abc123"');
    });

    it("script タグを描画しない", async () => {
      const html = await renderTopicHtml(
        "前の文\n\n<script>alert('XSS')</script>\n\n後の文"
      );

      expect(html).not.toContain("<script");
      expect(html).not.toContain("alert");
      expect(html).toContain("<p>前の文</p>");
      expect(html).toContain("<p>後の文</p>");
    });

    it("HTML のタグとイベント属性を描画しない", async () => {
      const html = await renderTopicHtml(
        [
          '<img src="x" onerror="alert(1)">',
          '<div style="position:fixed" onclick="alert(2)">覆う</div>',
          '<iframe src="https://evil.example.com/"></iframe>',
          '<a href="javascript:alert(3)">リンク</a>',
        ].join("\n\n")
      );

      expect(html).not.toMatch(/<(img|div|iframe|a)\b/);
      expect(html).not.toMatch(/onerror|onclick|style=|javascript:/);
      expect(html).not.toContain("evil.example.com");
    });

    it("Markdown のリンクと画像でも、javascript: の URL を描画しない", async () => {
      const html = await renderTopicHtml(
        "[押してください](javascript:alert(1))\n\n![画像](javascript:alert(2))"
      );

      expect(html).not.toContain("javascript:");
      expect(html).toContain("押してください");
    });
  });
});
