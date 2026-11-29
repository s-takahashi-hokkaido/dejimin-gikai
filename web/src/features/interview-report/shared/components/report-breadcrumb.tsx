import type { InterviewSubjectRef } from "@dejimin-gikai/shared/interview-subject";
import { Breadcrumb, type BreadcrumbItem } from "@/components/ui/breadcrumb";
import {
  getInterviewReportCompleteLink,
  getSubjectDetailLink,
  getSubjectInterviewLPLink,
} from "@/features/interview-config/shared/utils/interview-links";
import { PLAZA_PATH } from "@/features/plaza/shared/utils/plaza-list-params";

interface ReportBreadcrumbProps {
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
  reportId?: string;
  additionalItems?: BreadcrumbItem[];
}

export function ReportBreadcrumb({
  subject,
  reportId,
  additionalItems = [],
}: ReportBreadcrumbProps) {
  // 議案は TOP → 議案詳細、議題は TOP → AIインタビュー広場 → 議題
  const subjectItems: BreadcrumbItem[] =
    subject.kind === "topic"
      ? [
          { label: "AIインタビュー広場", href: PLAZA_PATH },
          { label: "議題", href: getSubjectDetailLink(subject) },
        ]
      : [{ label: "議案詳細", href: getSubjectDetailLink(subject) }];

  const baseItems: BreadcrumbItem[] = [
    { label: "TOP", href: "/" },
    ...subjectItems,
    { label: "AIインタビュー", href: getSubjectInterviewLPLink(subject) },
    {
      label: "レポート",
      href: reportId ? getInterviewReportCompleteLink(reportId) : undefined,
    },
  ];

  return <Breadcrumb items={[...baseItems, ...additionalItems]} />;
}
