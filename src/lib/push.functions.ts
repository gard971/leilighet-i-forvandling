import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMember } from "./auth.server";
import { NOTIFICATION_TYPES } from "./constants";
import { q } from "./db.server";
import { getVapid, sendTest } from "./push.server";

export const getPushState = createServerFn({ method: "GET" }).handler(async () => {
  const me = await requireMember();
  const vapid = await getVapid();
  const rows = await q<{ type: string; enabled: boolean }>(
    `select type, enabled from notification_prefs where member_id = $1`,
    [me.id],
  );
  const prefs: Record<string, boolean> = {};
  for (const t of NOTIFICATION_TYPES) prefs[t.id] = true;
  for (const r of rows) prefs[r.type] = r.enabled;
  return { publicKey: vapid.publicKey, prefs };
});

export const subscribePush = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ endpoint: z.string().url().max(2000), p256dh: z.string().max(300), auth: z.string().max(300) }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(
      `insert into push_subscriptions (endpoint, member_id, p256dh, auth) values ($1, $2, $3, $4)
       on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      [data.endpoint, me.id, data.p256dh, data.auth],
    );
    return { ok: true };
  });

export const unsubscribePush = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ endpoint: z.string().max(2000) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(`delete from push_subscriptions where endpoint = $1 and member_id = $2`, [data.endpoint, me.id]);
    return { ok: true };
  });

export const setPushPref = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ type: z.enum(NOTIFICATION_TYPES.map((t) => t.id) as [string, ...string[]]), enabled: z.boolean() }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(
      `insert into notification_prefs (member_id, type, enabled) values ($1, $2, $3)
       on conflict (member_id, type) do update set enabled = excluded.enabled`,
      [me.id, data.type, data.enabled],
    );
    return { ok: true };
  });

export const sendTestPush = createServerFn({ method: "POST" }).handler(async () => {
  const me = await requireMember();
  return { sent: await sendTest(me) };
});
