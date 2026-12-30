import { createHash, timingSafeEqual } from "node:crypto";
import { generateCode, normalizeCode, takeAttempt } from "./auth.server";
import { newId, q } from "./db.server";
import type { AiCodeInfo } from "./types";

/** AI readings a home gets before a code is needed (temporary, test phase). */
export const FREE_SCANS = 1;
const MIN_MASTER_LENGTH = 12;

const digest = (v: string) => createHash("sha256").update(v).digest();
const lookupOf = (code: string) => digest(normalizeCode(code)).toString("hex");

/** Uses one AI reading. One atomic statement, so two phones cannot both take the last one. */
export async function takeScan(homeId: string): Promise<boolean> {
  const rows = await q(
    `update homes set ai_scans = ai_scans + 1
     where id = $1 and (ai_unlocked or ai_scans < $2::int + ai_extra) returning id`,
    [homeId, FREE_SCANS],
  );
  return rows.length > 0;
}

export async function returnScan(homeId: string): Promise<void> {
  await q(`update homes set ai_scans = greatest(ai_scans - 1, 0) where id = $1`, [homeId]);
}

export type UnlockResult = { ok: true } | { ok: false; error: "wrong" | "blocked" | "not_set" };

/**
 * Gives a home more AI readings with a code made on the admin page, or unlimited readings with
 * MASTER_CODE from the server settings. A code works once per home, for a limited number of homes.
 */
export async function unlockAi(homeId: string, code: string): Promise<UnlockResult> {
  const master = process.env["MASTER_CODE"] ?? "";
  const hasMaster = master.length >= MIN_MASTER_LENGTH;
  const active = await q<{ n: number }>(`select count(*)::int as n from ai_codes where not revoked`);
  if (!hasMaster && (active[0]?.n ?? 0) === 0) return { ok: false, error: "not_set" };
  const homeKey = `master:${homeId}`;
  if (!(await takeAttempt(homeKey, 10, 15 * 60))) return { ok: false, error: "blocked" };
  // New homes are free to make, so guesses are also counted across all homes.
  if (!(await takeAttempt("master", 300, 60 * 60))) return { ok: false, error: "blocked" };

  if (hasMaster && timingSafeEqual(digest(code.trim()), digest(master))) {
    await q(`update homes set ai_unlocked = true where id = $1`, [homeId]);
  } else {
    // One statement takes a use, so a code for one home cannot be shared by two at once.
    const used = await q<{ id: string; scans: number | null }>(
      `update ai_codes c set uses = uses + 1
       where c.code_lookup = $1 and not c.revoked and c.uses < c.max_homes
         and not exists (select 1 from ai_code_uses u where u.code_id = c.id and u.home_id = $2)
       returning c.id, c.scans`,
      [lookupOf(code), homeId],
    );
    const hit = used[0];
    if (!hit) return { ok: false, error: "wrong" };
    await q(`insert into ai_code_uses (code_id, home_id) values ($1, $2) on conflict do nothing`, [hit.id, homeId]);
    if (hit.scans === null) await q(`update homes set ai_unlocked = true where id = $1`, [homeId]);
    else await q(`update homes set ai_extra = ai_extra + $2::int where id = $1`, [homeId, hit.scans]);
  }
  await q(`delete from sign_in_attempts where key = $1`, [homeKey]);
  return { ok: true };
}

/** Makes a new code. Only its hash is stored, so it can be shown just once. */
export async function createAiCode(label: string, maxHomes: number, scans: number | null): Promise<string> {
  const code = generateCode();
  await q(`insert into ai_codes (id, label, code_lookup, max_homes, scans) values ($1, $2, $3, $4, $5)`, [
    newId(),
    label,
    lookupOf(code),
    maxHomes,
    scans,
  ]);
  return code;
}

/** A revoked code cannot be used again. Homes keep the readings they already got. */
export async function revokeAiCode(id: string): Promise<void> {
  await q(`update ai_codes set revoked = true where id = $1`, [id]);
}

export async function listAiCodes(): Promise<AiCodeInfo[]> {
  const rows = await q<{
    id: string; label: string; max_homes: number; scans: number | null; uses: number; revoked: boolean; created_at: string;
  }>(`select id, label, max_homes, scans, uses, revoked, created_at from ai_codes order by created_at desc`);
  return rows.map((r) => ({
    id: r.id, label: r.label, maxHomes: r.max_homes, scans: r.scans, uses: r.uses, revoked: r.revoked, createdAt: r.created_at,
  }));
}

export async function grantScans(homeId: string, count: number): Promise<void> {
  await q(`update homes set ai_extra = ai_extra + $2::int where id = $1`, [homeId, count]);
}

/** Takes away everything beyond the free readings; used readings stay counted. */
export async function resetAi(homeId: string): Promise<void> {
  await q(`update homes set ai_unlocked = false, ai_extra = 0 where id = $1`, [homeId]);
}
