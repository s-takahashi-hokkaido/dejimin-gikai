import { parseMarkdown } from "@/lib/markdown";
import { MARKDOWN_CONTENT_CLASS_NAME } from "@/lib/markdown/markdown-content-class-name";
import type { BillWithContent } from "../../../shared/types";

interface BillContentProps {
  bill: BillWithContent;
}

export async function BillContent({ bill }: BillContentProps) {
  const markdownContent = bill.bill_content?.content;

  if (!markdownContent) {
    return null;
  }

  const content = await parseMarkdown(markdownContent);

  return <div className={MARKDOWN_CONTENT_CLASS_NAME}>{content}</div>;
}
