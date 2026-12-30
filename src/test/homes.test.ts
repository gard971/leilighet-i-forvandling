// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const cookies = new Map<string, string>();
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string) => cookies.get(name),
  setCookie: (name: string, value: string) => void cookies.set(name, value),
  deleteCookie: (name: string) => void cookies.delete(name),
  getRequestHeader: () => undefined,
}));

import { adminHomes, adminSignIn, adminStats, deleteHome, isAdmin } from "@/lib/admin.server";
import { createAiCode, returnScan, revokeAiCode, takeScan, unlockAi } from "@/lib/ai-quota.server";
import { createHome, getMember, joinWithCode, namesForCode } from "@/lib/auth.server";
import { newId, q } from "@/lib/db.server";
import { mergeMembers, removeMember, renameMember } from "@/lib/members.server";

// Starting the in-memory database takes a few seconds, so it happens before the first test.
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("DATA_DIR", "memory://");
  await q(`select 1`);
}, 60_000);
beforeEach(() => cookies.clear());

async function homeId(): Promise<string> {
  const me = await getMember();
  if (!me) throw new Error("not signed in");
  return me.homeId;
}

describe("several homes", () => {
  it("lets each code into its own home only", async () => {
    const a = await createHome("Storgata", "Kari");
    const b = await createHome("Hytta", "Ola");
    expect(a.code).not.toBe(b.code);

    cookies.clear();
    expect(await joinWithCode(a.code, "Nora")).toEqual({ ok: true });
    expect((await getMember())?.homeName).toBe("Storgata");

    cookies.clear();
    expect(await joinWithCode(b.code, "Nora")).toEqual({ ok: true });
    expect((await getMember())?.homeName).toBe("Hytta");
  });

  it("refuses a code that belongs to no home", async () => {
    await createHome("Rekkehuset", "Kari");
    cookies.clear();
    expect(await joinWithCode("AAAA-BBBB-CCCC", "Nora")).toEqual({ ok: false, error: "wrong" });
    expect(await getMember()).toBeNull();
  });

  it("still accepts the code of a home made before several homes existed", async () => {
    const old = await createHome("Gamle boligen", "Kari");
    await q(`update homes set code_lookup = null where id = $1`, [await homeId()]);
    cookies.clear();
    expect(await joinWithCode(old.code, "Kari")).toEqual({ ok: true });
    expect((await getMember())?.homeName).toBe("Gamle boligen");
  });
});

describe("AI readings per home", () => {
  it("gives a home one reading, then refuses until the master code is entered", async () => {
    vi.stubEnv("MASTER_CODE", "riktig-masterkode-123");
    await createHome("Testbolig", "Kari");
    const id = await homeId();
    expect(await takeScan(id)).toBe(true);
    expect(await takeScan(id)).toBe(false);

    expect(await unlockAi(id, "feil-masterkode-12345")).toEqual({ ok: false, error: "wrong" });
    expect(await takeScan(id)).toBe(false);

    expect(await unlockAi(id, "riktig-masterkode-123")).toEqual({ ok: true });
    expect(await takeScan(id)).toBe(true);
    expect(await takeScan(id)).toBe(true);
  });

  it("counts each home on its own and unlocks only the home that entered the code", async () => {
    vi.stubEnv("MASTER_CODE", "riktig-masterkode-123");
    await createHome("Bolig A", "Kari");
    const a = await homeId();
    cookies.clear();
    await createHome("Bolig B", "Ola");
    const b = await homeId();
    expect(await takeScan(a)).toBe(true);
    expect(await unlockAi(a, "riktig-masterkode-123")).toEqual({ ok: true });
    expect(await takeScan(b)).toBe(true);
    expect(await takeScan(b)).toBe(false);
  });

  it("gives the reading back when it failed", async () => {
    await createHome("Bolig C", "Kari");
    const id = await homeId();
    expect(await takeScan(id)).toBe(true);
    await returnScan(id);
    expect(await takeScan(id)).toBe(true);
  });

  it("cannot be unlocked when no master code of at least 12 characters is set", async () => {
    vi.stubEnv("MASTER_CODE", "kort");
    await createHome("Bolig D", "Kari");
    expect(await unlockAi(await homeId(), "kort")).toEqual({ ok: false, error: "not_set" });
  });
});

describe("AI codes made by the admin", () => {
  it("gives the stated number of readings, once per home, to the stated number of homes", async () => {
    vi.stubEnv("MASTER_CODE", undefined);
    const code = await createAiCode("Test", 1, 2);
    await createHome("Kodebolig A", "Kari");
    const a = await homeId();
    cookies.clear();
    await createHome("Kodebolig B", "Ola");
    const b = await homeId();

    expect(await takeScan(a)).toBe(true);
    expect(await takeScan(a)).toBe(false);
    expect(await unlockAi(a, code)).toEqual({ ok: true });
    expect(await takeScan(a)).toBe(true);
    expect(await takeScan(a)).toBe(true);
    expect(await takeScan(a)).toBe(false);

    expect(await unlockAi(a, code)).toEqual({ ok: false, error: "wrong" });
    expect(await unlockAi(b, code)).toEqual({ ok: false, error: "wrong" });
  });

  it("refuses a code that was revoked", async () => {
    vi.stubEnv("MASTER_CODE", undefined);
    const code = await createAiCode("Trekkes tilbake", 5, null);
    const rows = await q<{ id: string }>(`select id from ai_codes where label = 'Trekkes tilbake'`);
    await revokeAiCode(rows[0]?.id ?? "");
    await createAiCode("Fortsatt aktiv", 5, null);
    await createHome("Kodebolig C", "Kari");
    expect(await unlockAi(await homeId(), code)).toEqual({ ok: false, error: "wrong" });
  });
});

describe("admin page", () => {
  it("is closed without a password of at least 12 characters", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "kort");
    expect(await adminSignIn("kort")).toEqual({ ok: false, error: "not_set" });
    expect(await isAdmin()).toBe(false);
  });

  it("opens only with the right password, and closes when the password changes", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "et-langt-adminpassord");
    expect(await adminSignIn("feil-passord-123456")).toEqual({ ok: false, error: "wrong" });
    expect(await isAdmin()).toBe(false);
    expect(await adminSignIn("et-langt-adminpassord")).toEqual({ ok: true });
    expect(await isAdmin()).toBe(true);
    vi.stubEnv("ADMIN_PASSWORD", "et-nytt-adminpassord");
    expect(await isAdmin()).toBe(false);
  });

  it("shows counts but never member names, and deleting a home removes its members", async () => {
    await createHome("Personvernbolig", "Fornavnsen");
    const id = await homeId();
    const before = await adminStats();
    const homes = await adminHomes();
    expect(homes.find((h) => h.id === id)).toMatchObject({ name: "Personvernbolig", members: 1, aiScans: 0, aiLimit: 1 });
    expect(JSON.stringify([before, homes])).not.toContain("Fornavnsen");

    await deleteHome(id);
    const after = await adminStats();
    expect(after.homes).toBe(before.homes - 1);
    expect(after.members).toBe(before.members - 1);
    expect(await getMember()).toBeNull();
  });
});

describe("one person on several devices", () => {
  const names = async (home: string) =>
    (await q<{ name: string }>(`select name from members where home_id = $1 order by created_at`, [home])).map((m) => m.name);

  it("joins the same person when the same name is used again, whatever the letter case", async () => {
    const home = await createHome("Toenheter", "Gard");
    const first = await getMember();
    cookies.clear();
    expect(await joinWithCode(home.code, "gard")).toEqual({ ok: true });
    const second = await getMember();
    expect(second?.id).toBe(first?.id);
    expect(await names(second?.homeId ?? "")).toEqual(["Gard"]);
  });

  it("shows the names in a home only to someone with its code", async () => {
    const home = await createHome("Navneliste", "Kari");
    cookies.clear();
    await joinWithCode(home.code, "Ola");
    cookies.clear();
    const shown = await namesForCode(home.code);
    expect(shown.ok && shown.members.map((m) => m.name)).toEqual(["Kari", "Ola"]);
    expect(await namesForCode("AAAA-BBBB-CCCC")).toEqual({ ok: false, error: "wrong" });
    expect(await getMember()).toBeNull();
  });

  it("refuses a new name that someone else in the home already has", async () => {
    const home = await createHome("Navnebytte", "Kari");
    const kari = await getMember();
    cookies.clear();
    await joinWithCode(home.code, "Ola");
    const ola = await getMember();
    if (!kari || !ola) throw new Error("not signed in");
    expect(await renameMember(ola.homeId, ola.id, "KARI")).toEqual({ ok: false, error: "taken" });
    expect(await renameMember(ola.homeId, ola.id, "Ola N")).toEqual({ ok: true });
    expect(await names(ola.homeId)).toEqual(["Kari", "Ola N"]);
  });

  it("merging moves what the person added and their signed-in device to the other name", async () => {
    const home = await createHome("Sammenslåing", "Gard");
    const gard = await getMember();
    cookies.clear();
    await joinWithCode(home.code, "Gard S");
    const dup = await getMember();
    if (!gard || !dup) throw new Error("not signed in");
    await q(`insert into tasks (id, home_id, title, created_by) values ($1, $2, 'Male stua', $3)`, [newId(), dup.homeId, dup.id]);

    expect(await mergeMembers(dup.homeId, dup.id, gard.id)).toEqual({ ok: true });
    expect(await names(gard.homeId)).toEqual(["Gard"]);
    const tasks = await q<{ created_by: string }>(`select created_by from tasks where home_id = $1`, [gard.homeId]);
    expect(tasks.map((t) => t.created_by)).toEqual([gard.id]);
    expect((await getMember())?.id).toBe(gard.id);
  });

  it("removing someone signs them out, and nobody can remove themselves", async () => {
    const home = await createHome("Fjerning", "Kari");
    const kari = await getMember();
    cookies.clear();
    await joinWithCode(home.code, "Ola");
    const ola = await getMember();
    if (!kari || !ola) throw new Error("not signed in");
    expect(await removeMember(kari.homeId, kari.id, kari.id)).toEqual({ ok: false, error: "self" });
    expect(await removeMember(kari.homeId, kari.id, ola.id)).toEqual({ ok: true });
    expect(await getMember()).toBeNull();
    expect(await names(kari.homeId)).toEqual(["Kari"]);
  });

  it("cannot rename, merge or remove someone in another home", async () => {
    await createHome("Mitt hjem", "Kari");
    const mine = await getMember();
    cookies.clear();
    await createHome("Naboen", "Ola");
    const other = await getMember();
    if (!mine || !other) throw new Error("not signed in");
    expect(await renameMember(mine.homeId, other.id, "Hacket")).toEqual({ ok: false, error: "missing" });
    expect(await mergeMembers(mine.homeId, other.id, mine.id)).toEqual({ ok: false, error: "missing" });
    expect(await removeMember(mine.homeId, mine.id, other.id)).toEqual({ ok: false, error: "missing" });
    expect(await names(other.homeId)).toEqual(["Ola"]);
  });
});
