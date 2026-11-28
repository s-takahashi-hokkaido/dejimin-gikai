/**
 * 広場トップのランダム一覧の乱数の種（seed）。機能設計 §4-4
 *
 * 訪問ごとにサーバーが seed を発行し、ページ送りと検索のリンクに引き継ぐ。
 * 並び順は「議題 ID と seed から計算したハッシュ値」の順（SQL 関数 list_open_plaza_topics）なので、
 * 同じ seed なら何ページ目でも順序が変わらず、同じ議題が2回出ない。
 *
 * seed には発行した時刻を入れる。発行より後にオープンした議題を一覧から外し、
 * 閲覧中に議題が増えてページの境界がずれる（同じ議題が2回出る）のを防ぐため。
 *
 * 形式: `<発行時刻のミリ秒の36進数>-<16桁の16進数>`（例: `mhx3k2a0-0123456789abcdef`）
 */

/**
 * seed の有効期間。過ぎた seed は新しい seed に置き換える。
 *
 * 古い URL（ブックマークや共有されたリンク）を開いた人に、発行より後にオープンした議題が
 * ずっと見えないままにならないようにする。1回の訪問で一覧を見続ける時間よりは十分に長くする。
 */
export const PLAZA_SEED_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * 発行時刻が今より先になっていても受け付ける幅（サーバーの間の時計のずれ）
 *
 * 議題の `opened_at` は管理画面（admin）の時計で、seed の発行時刻は web の時計で書く。
 * 本番ではどちらも同じホストで動くので、ずれはほぼ無い。幅を広く取ると、発行時刻を先にずらした seed で
 * 閲覧中にオープンした議題が一覧に入り、ページの境界がずれる余地が広がるので、小さくしておく。
 */
export const PLAZA_SEED_CLOCK_SKEW_MS = 60 * 1000;

/** seed の後半（乱数）の形。crypto の 8 バイトを16進数にしたもの */
const NONCE_PATTERN = /^[0-9a-f]{16}$/;

/** 36進数の時刻は 11 桁あれば西暦 4 万年台まで表せる */
const SEED_PATTERN = /^([0-9a-z]{1,11})-([0-9a-f]{16})$/;

export type PlazaSeed = {
  /** URL に載せる文字列。SQL 関数にもこのまま渡す */
  value: string;
  /** 発行した時刻。これより後にオープンした議題は一覧に含めない */
  issuedAt: Date;
};

/** 発行時刻と乱数から seed を作る */
export function createPlazaSeed(issuedAt: Date, nonce: string): PlazaSeed {
  const time = issuedAt.getTime();
  if (!Number.isSafeInteger(time) || time < 0) {
    throw new RangeError(`issuedAt must be a valid date: ${issuedAt}`);
  }
  if (!NONCE_PATTERN.test(nonce)) {
    throw new RangeError(`nonce must be 16 lowercase hex digits: ${nonce}`);
  }
  return {
    value: `${time.toString(36)}-${nonce}`,
    issuedAt: new Date(time),
  };
}

/**
 * URL の seed を読む。形が違う・有効期間を過ぎた・発行時刻が先すぎるものは null
 *
 * 配列（`?seed=a&seed=b`）は先頭を使う。
 */
export function parsePlazaSeed(
  raw: string | string[] | undefined,
  now: Date
): PlazaSeed | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;

  const match = SEED_PATTERN.exec(value);
  if (!match) return null;

  const time = Number.parseInt(match[1], 36);
  if (!Number.isSafeInteger(time)) return null;

  const age = now.getTime() - time;
  if (age > PLAZA_SEED_MAX_AGE_MS || age < -PLAZA_SEED_CLOCK_SKEW_MS) {
    return null;
  }

  // 先頭の 0 などで同じ時刻を別の文字列にできないよう、作り直した文字列と一致するものだけを受け付ける
  const seed = createPlazaSeed(new Date(time), match[2]);
  return seed.value === value ? seed : null;
}

export type ResolvedPlazaSeed = {
  seed: PlazaSeed;
  /** URL の seed が使えず、新しく発行したか（URL を差し替える必要がある） */
  issued: boolean;
};

/**
 * URL の seed が使えればそれを、使えなければ新しい seed を返す
 *
 * @param createNonce 新しく発行するときの乱数（16桁の16進数）。テストでは決まった値を渡す
 */
export function resolvePlazaSeed(
  raw: string | string[] | undefined,
  now: Date,
  createNonce: () => string
): ResolvedPlazaSeed {
  const parsed = parsePlazaSeed(raw, now);
  if (parsed) {
    return { seed: parsed, issued: false };
  }
  return { seed: createPlazaSeed(now, createNonce()), issued: true };
}
