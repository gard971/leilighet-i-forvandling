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
import { createHome, getMember, joinWithCode } from "@/lib/auth.server";
import { q } from "@/lib/db.server";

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
