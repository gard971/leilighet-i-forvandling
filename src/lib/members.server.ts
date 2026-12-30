import { q } from "./db.server";

export type MemberChange = { ok: true } | { ok: false; error: "missing" | "taken" | "self" };

async function inHome(homeId: string, ids: string[]): Promise<boolean> {
  const rows = await q<{ n: number }>(
    `select count(*)::int as n from members where home_id = $1 and id = any($2::text[])`,
    [homeId, ids],
  );
  return (rows[0]?.n ?? 0) === new Set(ids).size;
}

/** A name belongs to one person in a home, whatever the letter case. */
export async function renameMember(homeId: string, memberId: string, name: string): Promise<MemberChange> {
  const clean = name.trim();
  if (!clean || !(await inHome(homeId, [memberId]))) return { ok: false, error: "missing" };
  const taken = await q(
    `select 1 as x from members where home_id = $1 and lower(name) = lower($2) and id <> $3`,
    [homeId, clean, memberId],
  );
  if (taken.length > 0) return { ok: false, error: "taken" };
  await q(`update members set name = $1 where id = $2 and home_id = $3`, [clean, memberId, homeId]);
  return { ok: true };
}

/**
 * Makes two names one person: everything the first wrote, voted for and is signed in with moves
 * to the second, and the first disappears. The member is removed last, so a failure halfway
 * leaves both in place.
 */
export async function mergeMembers(homeId: string, fromId: string, intoId: string): Promise<MemberChange> {
  if (fromId === intoId) return { ok: false, error: "self" };
  if (!(await inHome(homeId, [fromId, intoId]))) return { ok: false, error: "missing" };
  for (const table of ["tasks", "topics", "shopping_items", "files", "proposals", "comments"]) {
    await q(`update ${table} set created_by = $1 where created_by = $2`, [intoId, fromId]);
  }
  await q(
    `delete from proposal_votes v where v.member_id = $2 and exists
       (select 1 from proposal_votes o where o.proposal_id = v.proposal_id and o.member_id = $1)`,
    [intoId, fromId],
  );
  await q(`update proposal_votes set member_id = $1 where member_id = $2`, [intoId, fromId]);
  await q(`update push_subscriptions set member_id = $1 where member_id = $2`, [intoId, fromId]);
  await q(`update sessions set member_id = $1 where member_id = $2`, [intoId, fromId]);
  await q(`delete from members where id = $1 and home_id = $2`, [fromId, homeId]);
  return { ok: true };
}

/** Removes someone and signs their devices out. What they added stays, without a name. */
export async function removeMember(homeId: string, actorId: string, memberId: string): Promise<MemberChange> {
  if (memberId === actorId) return { ok: false, error: "self" };
  if (!(await inHome(homeId, [memberId]))) return { ok: false, error: "missing" };
  await q(`delete from members where id = $1 and home_id = $2`, [memberId, homeId]);
  return { ok: true };
}
