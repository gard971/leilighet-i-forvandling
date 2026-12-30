import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, getRequestHeader, setCookie } from "@tanstack/react-start/server";
import { newId, q } from "./db.server";
import { COLORS } from "./constants";

const COOKIE = "rfr_session";
const COOKIE_OPTS = {
  httpOnly: true,
  secure: true,
  sameSite: "none" as const, // the editor preview is an iframe, which drops Lax cookies
  partitioned: true,
  path: "/",
};
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const MIN_CODE_LENGTH = 12;

export interface Member {
  id: string;
  name: string;
  color: string;
  homeId: string;
  homeName: string;
}

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateCode(): string {
  const bytes = randomBytes(MIN_CODE_LENGTH);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

function hashCode(code: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(normalizeCode(code), salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function verifyCode(code: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(normalizeCode(code), Buffer.from(saltHex, "hex"), 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Finds the home a code belongs to without hashing against every home.
const codeLookup = (code: string) => sha(normalizeCode(code));

// Attempt limits: one atomic statement, so parallel guesses cannot share a count.
export async function takeAttempt(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await q<{ ok: boolean }>(
    `insert into sign_in_attempts as a (key, attempts) values ($1, 1)
     on conflict (key) do update set
       attempts = case when a.window_start < now() - make_interval(secs => $3::double precision) then 1 else a.attempts + 1 end,
       window_start = case when a.window_start < now() - make_interval(secs => $3::double precision) then now() else a.window_start end
     returning a.attempts <= $2::int as ok`,
    [key, limit, windowSeconds],
  );
  return rows[0]?.ok === true;
}

export function clientAddress(): string {
  return getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? "none";
}

async function takeSharedAttempts(name: string): Promise<{ addressKey: string; sharedKey: string } | null> {
  const address = clientAddress();
  const addressKey = `shared:${name}:${address}`;
  const sharedKey = `shared:${name}`;
  if (!(await takeAttempt(addressKey, 30, 15 * 60))) return null;
  if (!(await takeAttempt(sharedKey, 3000, 60 * 60))) return null;
  return { addressKey, sharedKey };
}

async function returnSharedAttempts(keys: { addressKey: string; sharedKey: string }) {
  await q(`delete from sign_in_attempts where key = $1`, [keys.addressKey]);
  await q(`update sign_in_attempts set attempts = greatest(attempts - 1, 0) where key = $1`, [
    keys.sharedKey,
  ]);
}

async function startSession(memberId: string, sessionVersion: number) {
  const token = randomBytes(32).toString("base64url");
  await q(`insert into sessions (token_hash, member_id, session_version) values ($1, $2, $3)`, [
    sha(token),
    memberId,
    sessionVersion,
  ]);
  setCookie(COOKIE, token, { ...COOKIE_OPTS, maxAge: 60 * 60 * 24 * 365 });
}

// The name is only a label for who did what: joining with a name that exists reuses that person.
async function findOrCreateMember(homeId: string, name: string): Promise<string> {
  const existing = await q<{ id: string }>(
    `select id from members where home_id = $1 and lower(name) = lower($2)`,
    [homeId, name],
  );
  if (existing[0]) return existing[0].id;
  const count = await q<{ n: number }>(`select count(*)::int as n from members where home_id = $1`, [
    homeId,
  ]);
  const color = COLORS[(count[0]?.n ?? 0) % COLORS.length] ?? COLORS[0]!;
  const id = newId();
  await q(`insert into members (id, home_id, name, color) values ($1, $2, $3, $4)`, [
    id,
    homeId,
    name,
    color,
  ]);
  return id;
}

export async function homeExists(): Promise<boolean> {
  const rows = await q<{ n: number }>(`select count(*)::int as n from homes`);
  return (rows[0]?.n ?? 0) > 0;
}

// Every home is separate: its own code, members, sessions and data.
export async function createHome(homeName: string, memberName: string): Promise<{ code: string }> {
  const code = generateCode();
  const homeId = newId();
  await q(`insert into homes (id, name, code_hash, code_lookup) values ($1, $2, $3, $4)`, [
    homeId,
    homeName,
    hashCode(code),
    codeLookup(code),
  ]);
  const memberId = await findOrCreateMember(homeId, memberName);
  await startSession(memberId, 1);
  return { code };
}

export type JoinResult = { ok: true } | { ok: false; error: "wrong" | "blocked" };
export type NamesResult =
  | { ok: true; members: { id: string; name: string; color: string }[] }
  | { ok: false; error: "wrong" | "blocked" };

type HomeRow = { id: string; code_hash: string; session_version: number };

async function findHomeByCode(code: string): Promise<HomeRow | null> {
  if (normalizeCode(code).length < MIN_CODE_LENGTH) return null;
  const lookup = codeLookup(code);
  const found = await q<HomeRow>(`select id, code_hash, session_version from homes where code_lookup = $1`, [lookup]);
  let home = found.find((h) => verifyCode(code, h.code_hash));
  if (!home) {
    // Homes created before codes could be looked up are checked one by one, once.
    const older = await q<HomeRow>(`select id, code_hash, session_version from homes where code_lookup is null`);
    home = older.find((h) => verifyCode(code, h.code_hash));
    if (home) await q(`update homes set code_lookup = $1 where id = $2`, [lookup, home.id]);
  }
  return home ?? null;
}

async function findHomeByInvite(token: string): Promise<{ id: string; session_version: number } | null> {
  const rows = await q<{ id: string; session_version: number }>(
    `select h.id, h.session_version from invites i join homes h on h.id = i.home_id
     where i.token_hash = $1 and i.expires_at > now()`,
    [sha(token)],
  );
  return rows[0] ?? null;
}

const namesIn = (homeId: string) =>
  q<{ id: string; name: string; color: string }>(
    `select id, name, color from members where home_id = $1 order by created_at`,
    [homeId],
  );

export async function joinWithCode(code: string, memberName: string): Promise<JoinResult> {
  const keys = await takeSharedAttempts("home-code");
  if (!keys) return { ok: false, error: "blocked" };
  const home = await findHomeByCode(code);
  if (!home) return { ok: false, error: "wrong" };
  await returnSharedAttempts(keys);
  const memberId = await findOrCreateMember(home.id, memberName);
  await startSession(memberId, home.session_version);
  return { ok: true };
}

export async function joinWithInvite(token: string, memberName: string): Promise<JoinResult> {
  const keys = await takeSharedAttempts("invite");
  if (!keys) return { ok: false, error: "blocked" };
  const home = await findHomeByInvite(token);
  if (!home) return { ok: false, error: "wrong" };
  await returnSharedAttempts(keys);
  const memberId = await findOrCreateMember(home.id, memberName);
  await startSession(memberId, home.session_version);
  return { ok: true };
}

// The names in a home are shown only to someone who already holds its code or an invitation,
// and guesses count against the same limits as joining.
export async function namesForCode(code: string): Promise<NamesResult> {
  const keys = await takeSharedAttempts("home-code");
  if (!keys) return { ok: false, error: "blocked" };
  const home = await findHomeByCode(code);
  if (!home) return { ok: false, error: "wrong" };
  await returnSharedAttempts(keys);
  return { ok: true, members: await namesIn(home.id) };
}

export async function namesForInvite(token: string): Promise<NamesResult> {
  const keys = await takeSharedAttempts("invite");
  if (!keys) return { ok: false, error: "blocked" };
  const home = await findHomeByInvite(token);
  if (!home) return { ok: false, error: "wrong" };
  await returnSharedAttempts(keys);
  return { ok: true, members: await namesIn(home.id) };
}

export async function createInvite(homeId: string): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await q(`delete from invites where expires_at < now()`);
  await q(
    `insert into invites (token_hash, home_id, expires_at) values ($1, $2, now() + interval '7 days')`,
    [sha(token), homeId],
  );
  return token;
}

export async function getMember(): Promise<Member | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const rows = await q<{ id: string; name: string; color: string; home_id: string; home_name: string }>(
    `select m.id, m.name, m.color, m.home_id, h.name as home_name
     from sessions s join members m on m.id = s.member_id join homes h on h.id = m.home_id
     where s.token_hash = $1 and s.session_version = h.session_version`,
    [sha(token)],
  );
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, name: r.name, color: r.color, homeId: r.home_id, homeName: r.home_name };
}

export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) throw new Error("Ikke innlogget");
  return member;
}

// A new code signs everyone else out; the person who changed it stays signed in.
export async function regenerateCode(member: Member): Promise<string> {
  const code = generateCode();
  const rows = await q<{ session_version: number }>(
    `update homes set code_hash = $1, code_lookup = $3, session_version = session_version + 1 where id = $2 returning session_version`,
    [hashCode(code), member.homeId, codeLookup(code)],
  );
  const version = rows[0]?.session_version ?? 1;
  await q(`delete from invites where home_id = $1`, [member.homeId]);
  await q(
    `delete from sessions where member_id in (select id from members where home_id = $1)`,
    [member.homeId],
  );
  await startSession(member.id, version);
  return code;
}

export async function endSession() {
  const token = getCookie(COOKIE);
  if (token) await q(`delete from sessions where token_hash = $1`, [sha(token)]);
  deleteCookie(COOKIE, COOKIE_OPTS);
}
