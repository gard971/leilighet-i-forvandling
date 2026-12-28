import type { NotificationType } from "./constants";

export interface PrefRow {
  memberId: string;
  type: string;
  enabled: boolean;
}

/**
 * Who gets a notification: everyone in the home except the person who did the action,
 * minus those who switched this type off. A type is on until someone switches it off.
 */
export function pickRecipients(
  memberIds: string[],
  prefs: PrefRow[],
  actorId: string,
  type: NotificationType,
): string[] {
  const off = new Set(prefs.filter((p) => p.type === type && !p.enabled).map((p) => p.memberId));
  return memberIds.filter((id) => id !== actorId && !off.has(id));
}
