import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminConfigured, adminHomes, adminSignIn, adminSignOut, adminStats, deleteHome, isAdmin, requireAdmin } from "./admin.server";
import { createAiCode, grantScans, listAiCodes, resetAi, revokeAiCode } from "./ai-quota.server";

const id = z.string().min(1).max(64);

export const getAdminState = createServerFn({ method: "GET" }).handler(async () => ({
  configured: adminConfigured(),
  signedIn: await isAdmin(),
}));

export const adminSignInFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => adminSignIn(data.password));

export const adminSignOutFn = createServerFn({ method: "POST" }).handler(async () => {
  await adminSignOut();
  return { ok: true };
});

export const getAdminOverview = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const [stats, homes, codes] = await Promise.all([adminStats(), adminHomes(), listAiCodes()]);
  return { stats, homes, codes };
});

export const createAiCodeFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        label: z.string().trim().min(1).max(60),
        maxHomes: z.number().int().min(1).max(1000),
        scans: z.number().int().min(1).max(1000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    return { code: await createAiCode(data.label, data.maxHomes, data.scans) };
  });

export const revokeAiCodeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await revokeAiCode(data.id);
    return { ok: true };
  });

export const grantScansFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ homeId: id, count: z.number().int().min(1).max(100) }).parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await grantScans(data.homeId, data.count);
    return { ok: true };
  });

export const resetAiFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ homeId: id }).parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await resetAi(data.homeId);
    return { ok: true };
  });

export const deleteHomeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ homeId: id }).parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await deleteHome(data.homeId);
    return { ok: true };
  });
