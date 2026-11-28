import type {
  InterviewSubject,
  InterviewSubjectRef,
} from "@dejimin-gikai/shared/interview-subject";
import type { Database } from "@dejimin-gikai/supabase";

// Database types
export type InterviewSession =
  Database["public"]["Tables"]["interview_sessions"]["Row"];
export type InterviewSessionInsert =
  Database["public"]["Tables"]["interview_sessions"]["Insert"];
export type InterviewSessionUpdate =
  Database["public"]["Tables"]["interview_sessions"]["Update"];

export type InterviewMessage =
  Database["public"]["Tables"]["interview_messages"]["Row"];
export type InterviewMessageInsert =
  Database["public"]["Tables"]["interview_messages"]["Insert"];

export type InterviewReport =
  Database["public"]["Tables"]["interview_report"]["Row"];
export type InterviewReportInsert =
  Database["public"]["Tables"]["interview_report"]["Insert"];

export type InterviewQuestion =
  Database["public"]["Tables"]["interview_questions"]["Row"];

// Request types
export interface InterviewChatRequestParams {
  messages: Array<{ role: string; content: string }>;
  /** インタビューの対象（議案か議題か） */
  subject: InterviewSubjectRef;
  currentStage: "chat" | "summary" | "summary_complete";
  isRetry?: boolean;
  nextQuestionId?: string;
}

/** インタビューの対象の中身と、その見出し */
export type InterviewSubjectWithHeading = {
  subject: InterviewSubject;
  /**
   * 見出し。最初の挨拶で「〜についてのインタビュー」と示す名前。
   * 議案は内容のタイトル（内容が無ければ議案名）で、プロンプトに渡す `subject.title`（内容が無ければ空文字）とは別に持つ
   */
  heading: string;
};
