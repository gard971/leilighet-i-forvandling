// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const cookies = new Map<string, string>();
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (name: string) => cookies.get(name),
  setCookie: (name: string, value: string) => void cookies.set(name, value),
  deleteCookie: (name: string) => void cookies.delete(name),
  getRequestHeader: () => undefined,
}));

import { returnScan, takeScan, unlockAi } from "@/lib/ai-quota.server";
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
