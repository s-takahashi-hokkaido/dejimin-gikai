import "server-only";

import { siteConfig } from "@/config/site.config";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import {
  interviewConfigAcceptsResponses,
  type PlazaFlagOptions,
} from "../../shared/utils/interview-accepts-responses";
import {
  findInterviewConfigSubjectState,
  findInterviewSessionSubjectState,
} from "../repositories/interview-session-repository";

/**
 * そのインタビュー設定で回答を受け付けていなければ、ChatError（INTERVIEW_NOT_ACCEPTING）を投げる
 *
 * 議題（AIインタビュー広場）は、広場の機能フラグがオンで、議題がオープン中のときだけ受け付ける。議案の設定は素通りさせる（これまでと同じ）。
 * 設定が見つからないときも素通りさせる（その後の書き込みが外部キーで失敗する。これまでと同じ）。
 */
export async function assertConfigAcceptsResponses(
  interviewConfigId: string,
  { plazaEnabled = siteConfig.features.plaza }: PlazaFlagOptions = {}
): Promise<void> {
  const state = await findInterviewConfigSubjectState(interviewConfigId);
  if (state && !interviewConfigAcceptsResponses(state, { plazaEnabled })) {
    throw new ChatError(ChatErrorCode.INTERVIEW_NOT_ACCEPTING);
  }
}

/**
 * そのセッションの対象が回答を受け付けていなければ、ChatError（INTERVIEW_NOT_ACCEPTING）を投げる
 *
 * 完了・やり直しのように、セッション ID だけを受け取る操作で使う。セッションが見つからなければ素通りさせる
 * （所有者の確認で先に拒まれる）。
 */
export async function assertSessionAcceptsResponses(
  sessionId: string,
  { plazaEnabled = siteConfig.features.plaza }: PlazaFlagOptions = {}
): Promise<void> {
  const state = await findInterviewSessionSubjectState(sessionId);
  if (state && !interviewConfigAcceptsResponses(state, { plazaEnabled })) {
    throw new ChatError(ChatErrorCode.INTERVIEW_NOT_ACCEPTING);
  }
}
