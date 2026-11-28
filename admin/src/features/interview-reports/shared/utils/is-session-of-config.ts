/**
 * そのインタビューセッションが、指定したインタビュー設定のものか
 *
 * 回答の詳細は URL の対象（議案か議題）とセッションの ID の組で開く。
 * 対象の設定のセッションでなければ、ほかの議題（取り下げた議題など）の回答を、
 * 読める議題の URL から開けてしまうので、詳細を読む前にこれで確かめる。
 */
export function isSessionOfConfig(
  session: { interview_config_id: string },
  configId: string
): boolean {
  return session.interview_config_id === configId;
}
