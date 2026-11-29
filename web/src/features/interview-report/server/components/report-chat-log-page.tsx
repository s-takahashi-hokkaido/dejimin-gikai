import "server-only";

import { Bot, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSubjectDetailLink } from "@/features/interview-config/shared/utils/interview-links";
import { PlazaTopicAuthorLine } from "@/features/plaza/client/components/plaza-topic-author-line";
import { ReactionButtons } from "@/features/report-reaction/client/components/reaction-buttons";
import { getReportReactions } from "@/features/report-reaction/server/loaders/get-report-reactions";
import { BackToSubjectButton } from "../../shared/components/back-to-subject-button";
import { BackToReportButton } from "../../shared/components/back-to-report-button";
import { IntervieweeInfo } from "../../shared/components/interviewee-info";
import { OpinionsList } from "../../shared/components/opinions-list";
import { ReportBreadcrumb } from "../../shared/components/report-breadcrumb";
import { ReportMetaInfo } from "../../shared/components/report-meta-info";
import { parseOpinions } from "../../shared/utils/format-utils";
import { isTopicReportPublished } from "../../shared/utils/report-access";
import { countCharacters } from "../../shared/utils/report-utils";
import { getReportWithMessagesForPage } from "../loaders/get-report-with-messages";

interface ReportChatLogPageProps {
  reportId: string;
}

export async function ReportChatLogPage({ reportId }: ReportChatLogPageProps) {
  const data = await getReportWithMessagesForPage(reportId);

  if (!data) {
    notFound();
  }

  const { report, messages, subject } = data;
  const isTopic = subject.ref.kind === "topic";
  const characterCount = countCharacters(messages);
  const opinions = parseOpinions(report.opinions);
  // 共感のボタンは公開したレポートのためのもの。議題のレポートは、クローズ後に公開したものだけに出す
  // （オープン中に本人が開いたとき・公開していないときは出さない。K6）
  const showsReactions =
    !isTopic ||
    isTopicReportPublished({
      topicClosed: subject.topicStatus === "closed",
      isPublicByUser: report.is_public_by_user,
      isPublicByAdmin: report.is_public_by_admin,
    });
  const reactionData = showsReactions
    ? await getReportReactions(reportId)
    : null;

  return (
    <div className="min-h-dvh bg-mirai-surface">
      {/* Header Section */}
      <div className="px-4 pt-24 pb-8">
        <div className="flex flex-col items-center">
          {/* Title */}
          <h1 className="text-2xl font-bold text-center text-gray-800">
            インタビューレポート
          </h1>

          {/* Bill Name / Topic */}
          <Link
            href={getSubjectDetailLink(subject.ref)}
            className="text-sm text-black underline mt-2"
          >
            {subject.title}
          </Link>
          {subject.author && (
            <PlazaTopicAuthorLine author={subject.author} className="mt-2" />
          )}

          {/* Stance and Meta Info */}
          <div className="mt-8">
            <ReportMetaInfo
              stance={report.stance}
              role={report.role}
              sessionStartedAt={report.session_started_at}
              characterCount={characterCount}
              variant="chat-log"
            />
          </div>
        </div>
      </div>

      {/* Content Sections */}
      <div className="px-4 py-8">
        <div className="flex flex-col gap-9">
          {/* Interviewee Info */}
          <IntervieweeInfo roleDescription={report.role_description} />

          {/* Chat Log Section */}
          <div className="flex flex-col gap-4">
            <h2 className="text-xl font-bold text-gray-800">
              🎤すべての会話ログ
            </h2>
            <div className="bg-white rounded-2xl p-6">
              <div className="flex flex-col gap-4">
                {messages.map((message) => (
                  <ChatMessage key={message.id} message={message} />
                ))}
              </div>
            </div>
          </div>

          {/* Opinions Section */}
          <OpinionsList opinions={opinions} />

          {/* Back to Report / Bill Buttons */}
          <div className="flex flex-col gap-3">
            <BackToReportButton reportId={reportId} />
            <BackToSubjectButton subject={subject.ref} />
          </div>

          {/* Breadcrumb Navigation */}
          <ReportBreadcrumb
            subject={subject.ref}
            reportId={reportId}
            additionalItems={[{ label: "すべての会話ログ" }]}
          />
        </div>
      </div>

      {/* Reaction Buttons - Fixed at bottom */}
      {reactionData && (
        <ReactionButtons reportId={reportId} initialData={reactionData} />
      )}
    </div>
  );
}

interface ChatMessageProps {
  message: {
    id: string;
    role: "assistant" | "user";
    content: string;
  };
}

/**
 * メッセージのcontentからテキスト部分を抽出する。
 * AIメッセージはJSON形式（{text, quick_replies, ...}）で保存されているため、
 * textフィールドを取り出す。JSONでない場合はそのまま返す。
 */
function getMessageDisplayText(content: string): string {
  try {
    const parsed = JSON.parse(content);
    if (typeof parsed === "object" && parsed !== null && "text" in parsed) {
      return parsed.text ?? content;
    }
  } catch {
    // JSONでない場合はそのままテキストとして扱う
  }
  return content;
}

function ChatMessage({ message }: ChatMessageProps) {
  const isAssistant = message.role === "assistant";

  if (isAssistant) {
    const displayText = getMessageDisplayText(message.content);
    // AI message: icon on top left with gray background, then plain text below
    return (
      <div className="flex flex-col items-start gap-2">
        <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
          <Bot size={24} className="text-gray-600" />
        </div>
        <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap text-gray-800">
          {displayText}
        </p>
      </div>
    );
  }

  // User message: icon on top right, then bubble below
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="w-9 h-9 rounded-full bg-mirai-light-gradient flex items-center justify-center">
        <UserRound size={20} className="text-gray-600" />
      </div>
      <div className="bg-mirai-light-gradient rounded-2xl px-4 py-3 max-w-[85%]">
        <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap text-gray-800">
          {message.content}
        </p>
      </div>
    </div>
  );
}
