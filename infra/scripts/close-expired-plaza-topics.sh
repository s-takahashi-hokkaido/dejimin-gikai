#!/usr/bin/env bash
#
# AIインタビュー広場の定期実行。/etc/cron.d/gikai から毎日 4:00 に呼ぶ。
#
# admin の内部 API（POST /api/plaza-topics/close-expired）を呼び、
#   - オープンから30日を過ぎた議題をクローズする
#   - レポート（論点分析）を作る必要がある議題の分析を始める
#     （期限切れでクローズした議題に加えて、手動クローズの直後に作り損ねた議題・自動の再実行が止まった議題）
# 分析そのものは admin が応答を返した後に走らせるので、このスクリプトはすぐに終わる。
#
# 認証は論点分析の内部 API と同じく REVALIDATE_SECRET の Bearer トークン。
# 値は admin の env ファイル（/srv/gikai/admin.env）から読む。
# ホストの nginx（Basic 認証）を通さず、admin に直接送る（ADMIN_INTERNAL_URL と同じ宛先）。
#
# 手順:   docs/20260930_2104_さくらVPS構築手順.md 手順11
# 設計:   docs/20261112_2009_AIインタビュー広場_機能設計.md §6-4
#
# 機能フラグ（ADMIN_ENABLE_PLAZA）がオフの間は、admin が {"enabled":false} を返して何もしない。
# 公開（実装タスク分割の P12）より前から cron を置いておけるようにしてある。
#
# 環境変数で上から変えられる（既定値は VPS の配置）:
#   ADMIN_ENV_FILE  REVALIDATE_SECRET を読む env ファイル（既定 /srv/gikai/admin.env）
#   ADMIN_URL       admin の宛先（既定 http://127.0.0.1:3003）

# -E（errtrace）が無いと、関数の中で落ちた時に ERR トラップが動かない
set -Eeuo pipefail

readonly env_file="${ADMIN_ENV_FILE:-/srv/gikai/admin.env}"
readonly admin_url="${ADMIN_URL:-http://127.0.0.1:3003}"
readonly endpoint="${admin_url%/}/api/plaza-topics/close-expired"

log() {
  printf '%s %s\n' "$(date +'%Y-%m-%dT%H:%M:%S%z')" "$*" >&2
}

on_error() {
  local rc=$?
  log "ERROR: 期限切れの議題の処理に失敗した（exit ${rc}）"
  exit "${rc}"
}
trap on_error ERR

if [[ ! -r "${env_file}" ]]; then
  log "ERROR: ${env_file} が読めない。ADMIN_ENV_FILE を確かめる"
  exit 1
fi

# env ファイルは systemd の EnvironmentFile の形式（KEY=VALUE、クォート無し）。source せずに1行だけ読む。
# 同じキーが複数あれば、systemd と同じく後の行を使う
secret="$(grep -E '^REVALIDATE_SECRET=' "${env_file}" | tail -n 1 | cut -d= -f2- || true)"
# systemd と同じく、値全体を囲むクォート（"…" か '…'）は外す。admin が読む値と同じものを送るため
if [[ "${secret}" =~ ^\"(.*)\"$ || "${secret}" =~ ^\'(.*)\'$ ]]; then
  secret="${BASH_REMATCH[1]}"
fi
if [[ -z "${secret}" ]]; then
  log "ERROR: ${env_file} に REVALIDATE_SECRET が無い"
  exit 1
fi
# 下の curl の設定（"…" で囲む）を壊さないよう、" と \ は受け付けない（openssl rand -hex 32 の値なら含まない）
if [[ "${secret}" == *[\"\\]* ]]; then
  log "ERROR: REVALIDATE_SECRET に \" か \\ が含まれている。openssl rand -hex 32 の値にする"
  exit 1
fi

# トークンをコマンドラインに載せない（ps で見えるため）。curl の設定を標準入力から渡す。
# --fail-with-body: 401・500 では 0 以外で終わりつつ、本文（理由）は標準出力に出す。
# `|| rc=$?` で受けるのは、失敗したときも本文をログに残すため（ERR トラップに任せると本文が消える）
rc=0
response="$(
  printf 'header = "Authorization: Bearer %s"\n' "${secret}" |
    curl --silent --show-error --fail-with-body \
      --max-time 120 \
      --request POST \
      --config - \
      "${endpoint}"
)" || rc=$?

if ((rc != 0)); then
  log "ERROR: ${endpoint} の呼び出しに失敗した（curl exit ${rc}）。応答: ${response:-（なし）}"
  exit "${rc}"
fi

log "応答: ${response}"
