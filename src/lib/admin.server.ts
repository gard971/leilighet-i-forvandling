import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { FREE_SCANS } from "./ai-quota.server";
import { clientAddress, takeAttempt } from "./auth.server";
import { q } from "./db.server";
import type { AdminHome, AdminStats } from "./types";

const COOKIE = "rfr_admin";
const COOKIE_OPTS = { httpOnly: true, secure: true, sameSite: "none" as const, partitioned: true, path: "/" };
const MIN_PASSWORD_LENGTH = 12;
const SESSION_HOURS = 12;

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

/** The admin password comes from the server settings; too short counts as not set. */
function adminPassword(): string | null {
  const value = process.env["ADMIN_PASSWORD"] ?? "";
  return value.length >= MIN_PASSWORD_LENGTH ? value : null;
}

export const adminConfigured = () => adminPassword() !== null;

export type AdminSignIn = { ok: true } | { ok: false; error: "wrong" | "blocked" | "not_set" };

export async function adminSignIn(password: string): Promise<AdminSignIn> {
  const expected = adminPassword();
  if (!expected) return { ok: false, error: "not_set" };
  const addressKey = `person:admin:${clientAddress()}`;
  if (!(await takeAttempt(addressKey, 5, 15 * 60))) return { ok: false, error: "blocked" };
  if (!(await takeAttempt("person:admin", 50, 60 * 60))) return { ok: false, error: "blocked" };
  const a = createHash("sha256").update(password).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) return { ok: false, error: "wrong" };
  await q(`delete from sign_in_attempts where key = $1 or key = 'person:admin'`, [addressKey]);
  await q(`delete from admin_sessions where created_at < now() - make_interval(hours => $1::int)`, [SESSION_HOURS]);
  const token = randomBytes(32).toString("base64url");
  // The session carries a version of the password, so changing the password signs the admin out.
  await q(`insert into admin_sessions (token_hash, password_version) values ($1, $2)`, [sha(token), sha(expected)]);
  setCookie(COOKIE, token, { ...COOKIE_OPTS, maxAge: 60 * 60 * SESSION_HOURS });
  return { ok: true };
}

export async function isAdmin(): Promise<boolean> {
  const expected = adminPassword();
  const token = getCookie(COOKIE);
  if (!expected || !token) return false;
  const rows = await q(
    `select 1 as ok from admin_sessions
     where token_hash = $1 and password_version = $2 and created_at > now() - make_interval(hours => $3::int)`,
    [sha(token), sha(expected), SESSION_HOURS],
  );
  return rows.length > 0;
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("Ikke innlogget som administrator");
}

export async function adminSignOut(): Promise<void> {
  const token = getCookie(COOKIE);
  if (token) await q(`delete from admin_sessions where token_hash = $1`, [sha(token)]);
  deleteCookie(COOKIE, COOKIE_OPTS);
}

/** Totals only. Nothing here names a person or shows what a home has written or uploaded. */
export async function adminStats(): Promise<AdminStats> {
  // Attempt rows hold network addresses; they are only needed for a short while.
  await q(`delete from sign_in_attempts where window_start < now() - interval '1 day'`);
  const rows = await q<{
    homes: number; members: number; tasks: number; tasks_done: number; shopping: number; topics: number;
    files: number; file_bytes: number; ai_scans: number; push: number;
  }>(
    `select
      (select count(*)::int from homes) as homes,
      (select count(*)::int from members) as members,
      (select count(*)::int from tasks) as tasks,
      (select count(*)::int from tasks where done) as tasks_done,
      (select count(*)::int from shopping_items) as shopping,
      (select count(*)::int from topics) as topics,
      (select count(*)::int from files) as files,
      (select coalesce(sum(size), 0)::double precision from files) as file_bytes,
      (select coalesce(sum(ai_scans), 0)::int from homes) as ai_scans,
      (select count(*)::int from push_subscriptions) as push`,
  );
  const r = rows[0];
  return {
    homes: r?.homes ?? 0, members: r?.members ?? 0, tasks: r?.tasks ?? 0, tasksDone: r?.tasks_done ?? 0,
    shoppingItems: r?.shopping ?? 0, topics: r?.topics ?? 0, files: r?.files ?? 0, fileBytes: r?.file_bytes ?? 0,
    aiScans: r?.ai_scans ?? 0, devicesWithPush: r?.push ?? 0,
  };
}

export async function adminHomes(): Promise<AdminHome[]> {
  const rows = await q<{
    id: string; name: string; created_at: string; ai_scans: number; ai_extra: number; ai_unlocked: boolean;
    members: number; file_bytes: number;
  }>(
    `select h.id, h.name, h.created_at, h.ai_scans, h.ai_extra, h.ai_unlocked,
      (select count(*)::int from members m where m.home_id = h.id) as members,
      (select coalesce(sum(f.size), 0)::double precision from files f where f.home_id = h.id) as file_bytes
     from homes h order by h.created_at desc`,
  );
  return rows.map((r) => ({
    id: r.id, name: r.name, createdAt: r.created_at, members: r.members, fileBytes: r.file_bytes,
    aiScans: r.ai_scans, aiLimit: r.ai_unlocked ? null : FREE_SCANS + r.ai_extra,
  }));
}

/** Removes a home with its members, sessions, files and everything it has written. */
export async function deleteHome(homeId: string): Promise<void> {
  await q(`delete from homes where id = $1`, [homeId]);
  await q(`delete from sign_in_attempts where key = $1`, [`master:${homeId}`]);
}
