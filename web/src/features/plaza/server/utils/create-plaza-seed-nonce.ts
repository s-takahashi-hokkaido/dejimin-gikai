import "server-only";
import { randomBytes } from "node:crypto";

/** seed の乱数（8 バイトを16桁の16進数にしたもの）。plaza-seed.ts の形に合わせる */
export function createPlazaSeedNonce(): string {
  return randomBytes(8).toString("hex");
}
