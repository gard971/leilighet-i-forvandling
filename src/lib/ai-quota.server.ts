import { createHash, timingSafeEqual } from "node:crypto";
import { takeAttempt } from "./auth.server";
import { q } from "./db.server";

/** AI readings a home gets before the master code is needed (temporary, test phase). */
export const FREE_SCANS = 1;
const MIN_MASTER_LENGTH = 12;

const digest = (v: string) => createHash("sha256").update(v).digest();

/** Uses one AI reading. One atomic statement, so two phones cannot both take the last one. */
export async function takeScan(homeId: string): Promise<boolean> {
  const rows = await q(
    `update homes set ai_scans = ai_scans + 1 where id = $1 and (ai_unlocked or ai_scans < $2::int) returning id`,
    [homeId, FREE_SCANS],
  );
  return rows.length > 0;
}

export async function returnScan(homeId: string): Promise<void> {
  await q(`update homes set ai_scans = greatest(ai_scans - 1, 0) where id = $1`, [homeId]);
}

export type UnlockResult = { ok: true } | { ok: false; error: "wrong" | "blocked" | "not_set" };

/** The master code (MASTER_CODE on the server) lets a home keep using AI readings. */
export async function unlockAi(homeId: string, code: string): Promise<UnlockResult> {
  const master = process.env["MASTER_CODE"] ?? "";
  if (master.length < MIN_MASTER_LENGTH) return { ok: false, error: "not_set" };
  const homeKey = `master:${homeId}`;
  if (!(await takeAttempt(homeKey, 10, 15 * 60))) return { ok: false, error: "blocked" };
  // New homes are free to make, so guesses are also counted across all homes.
  if (!(await takeAttempt("master", 300, 60 * 60))) return { ok: false, error: "blocked" };
  if (!timingSafeEqual(digest(code.trim()), digest(master))) return { ok: false, error: "wrong" };
  await q(`delete from sign_in_attempts where key = $1`, [homeKey]);
  await q(`update homes set ai_unlocked = true where id = $1`, [homeId]);
  return { ok: true };
}
