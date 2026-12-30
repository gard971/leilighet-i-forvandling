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
  namesForCode,
  namesForInvite,
  regenerateCode,
  requireMember,
} from "./auth.server";
import { q } from "./db.server";
import { mergeMembers, removeMember, renameMember } from "./members.server";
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
    return { code: result.code };
  });

export const joinHomeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().max(100), name }).parse(d))
  .handler(async ({ data }) => joinWithCode(data.code, data.name));

export const joinInviteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().max(200), name }).parse(d))
  .handler(async ({ data }) => joinWithInvite(data.token, data.name));

// Both answer only to a valid code or invitation, so names never reach someone outside the home.
export const namesForCodeFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().max(100) }).parse(d))
  .handler(async ({ data }) => namesForCode(data.code));

export const namesForInviteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => namesForInvite(data.token));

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

const memberId = z.string().min(1).max(60);

export const renameMemberFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: memberId, name }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    return renameMember(me.homeId, data.id, data.name);
  });

export const mergeMembersFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ fromId: memberId, intoId: memberId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    return mergeMembers(me.homeId, data.fromId, data.intoId);
  });

export const removeMemberFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: memberId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    return removeMember(me.homeId, me.id, data.id);
  });
