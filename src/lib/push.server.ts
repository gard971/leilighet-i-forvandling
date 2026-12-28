import { q } from "./db.server";
import type { Member } from "./auth.server";
import type { NotificationType } from "./constants";
import { pickRecipients } from "./notify-rules";

export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

interface Vapid {
  publicKey: string;
  privateKey: string;
}

async function loadWebPush() {
  const mod = await import("web-push");
  return mod.default ?? mod;
}

// The key pair is created once and kept in the database, so no setup is needed.
export async function getVapid(): Promise<Vapid> {
  const read = async () => {
    const rows = await q<{ value: string }>(`select value from settings where key = 'vapid'`);
    return rows[0] ? (JSON.parse(rows[0].value) as Vapid) : null;
  };
  const existing = await read();
  if (existing) return existing;
  const webpush = await loadWebPush();
  const keys = webpush.generateVAPIDKeys();
  await q(`insert into settings (key, value) values ('vapid', $1) on conflict (key) do nothing`, [
    JSON.stringify(keys),
  ]);
  return (await read()) ?? keys;
}

async function sendTo(memberIds: string[], message: PushMessage): Promise<number> {
  if (memberIds.length === 0) return 0;
  const subs = await q<{ endpoint: string; p256dh: string; auth: string }>(
    `select endpoint, p256dh, auth from push_subscriptions where member_id = any($1::text[])`,
    [memberIds],
  );
  if (subs.length === 0) return 0;
  const webpush = await loadWebPush();
  const vapid = await getVapid();
  const subject = process.env["VAPID_SUBJECT"] ?? "mailto:rom-for-rom@example.com";
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(message),
          { vapidDetails: { subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey }, TTL: 60 * 60 * 24 },
        );
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await q(`delete from push_subscriptions where endpoint = $1`, [s.endpoint]);
        } else {
          console.error("Push failed", status, err instanceof Error ? err.message : err);
        }
      }
    }),
  );
  return sent;
}

async function recipients(actor: Member, type: NotificationType): Promise<string[]> {
  const members = await q<{ id: string }>(`select id from members where home_id = $1`, [actor.homeId]);
  const prefs = await q<{ member_id: string; type: string; enabled: boolean }>(
    `select p.member_id, p.type, p.enabled from notification_prefs p
     join members m on m.id = p.member_id where m.home_id = $1`,
    [actor.homeId],
  );
  return pickRecipients(
    members.map((m) => m.id),
    prefs.map((p) => ({ memberId: p.member_id, type: p.type, enabled: p.enabled })),
    actor.id,
    type,
  );
}

/** Notifies the others in the home. Never blocks or fails the action that caused it. */
export function notify(actor: Member, type: NotificationType, message: PushMessage): void {
  void (async () => {
    try {
      await sendTo(await recipients(actor, type), message);
    } catch (err) {
      console.error("Notify failed", err);
    }
  })();
}

export async function sendTest(member: Member): Promise<number> {
  return sendTo([member.id], {
    title: "Rom for rom",
    body: "Varsler virker på denne enheten.",
    url: "/mer",
  });
}

// Several items added in a row become one notification, sent a little after the last one.
const SHOPPING_DELAY_MS = 45_000;
const pending = (globalThis as unknown as {
  __rfrShopping?: Map<string, { names: string[]; timer: ReturnType<typeof setTimeout> }>;
});

export function notifyShoppingAdded(actor: Member, itemName: string): void {
  pending.__rfrShopping ??= new Map();
  const map = pending.__rfrShopping;
  const entry = map.get(actor.id);
  const names = entry ? [...entry.names, itemName] : [itemName];
  if (entry) clearTimeout(entry.timer);
  const timer = setTimeout(() => {
    map.delete(actor.id);
    const body =
      names.length === 1
        ? `${actor.name} la til ${names[0] ?? "en vare"}`
        : `${actor.name} la til ${names.length} varer: ${names.slice(0, 3).join(", ")}${names.length > 3 ? " …" : ""}`;
    notify(actor, "shopping_new", { title: "Handlelisten", body, url: "/handleliste" });
  }, SHOPPING_DELAY_MS);
  map.set(actor.id, { names, timer });
}
