import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 回答の閲覧の Server Action が、先頭で運営者であることを確かめているか
 *
 * 回答の閲覧の画面は議員・出馬者にも開いている（議案と AIインタビュー広場の議題の両方）。
 * 個別レポートの公開可否の切り替えは運営者だけなので、画面でスイッチを出さないだけでなく、
 * Server Action を直接呼ばれても拒否できているかを、ファイルの中身で確かめる。
 */
const ACTIONS_DIR = __dirname;

/** export した Server Action の本体で、最初に await している式 */
function firstAwaitedCall(source: string): string | null {
  const body = source.slice(source.indexOf("export async function"));
  const match = body.match(/await\s+([\w.]+)\(/);
  return match ? match[1] : null;
}

const actions = readdirSync(ACTIONS_DIR)
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
  .map((name) => ({
    name,
    source: readFileSync(path.join(ACTIONS_DIR, name), "utf8"),
  }));

describe("回答の閲覧の Server Action のガード", () => {
  it("Server Action が見つかる", () => {
    expect(actions.map((action) => action.name)).toContain(
      "update-report-visibility.ts"
    );
  });

  it.each(actions)("$name は Server Action として宣言されている", ({
    source,
  }) => {
    expect(source.startsWith('"use server";')).toBe(true);
  });

  it.each(actions)("$name は、ほかの処理より先に requireAdmin を待つ", ({
    source,
  }) => {
    expect(firstAwaitedCall(source)).toBe("requireAdmin");
  });
});
