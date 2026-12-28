import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  createHome,
  createInvite,
  endSession,
  getMember,
  homeExists,
  joinWithCode,
  joinWithInvite,
  regenerateCode,
  requireMember,
} from "./auth.server";
import { q } from "./db.server";
import type { MemberInfo } from "./types";

const name = z.string().trim().min(1).max(40);

export const getSessionState = createServerFn({ method: "GET" }).handler(async () => {
  const member = await getMember();
  return { member, homeExists: member ? true : await homeExists() };
});

export const createHomeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ homeName: z.string().trim().min(1).max(60), name }).parse(d))
  .handler(async ({ data }) => {
    const result = await createHome(data.homeName, data.name);
    return result ? { ok: true as const, code: result.code } : { ok: false as const };
  });

export const joinHomeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().max(100), name }).parse(d))
  .handler(async ({ data }) => joinWithCode(data.code, data.name));

export const joinInviteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().max(200), name }).parse(d))
  .handler(async ({ data }) => joinWithInvite(data.token, data.name));

export const createInviteFn = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireMember();
  return { token: await createInvite(me.homeId) };
});

export const regenerateCodeFn = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireMember();
  return { code: await regenerateCode(me) };
});

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  await endSession();
  return { ok: true };
});

export const listMembersFn = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireMember();
  return q<MemberInfo>(`select id, name, color from members where home_id = $1 order by created_at`, [
    me.homeId,
  ]);
});
