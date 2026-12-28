export const COLORS = [
  "oklch(0.62 0.15 40)",
  "oklch(0.55 0.11 200)",
  "oklch(0.6 0.13 145)",
  "oklch(0.58 0.14 300)",
  "oklch(0.66 0.13 80)",
  "oklch(0.52 0.12 255)",
  "oklch(0.6 0.16 10)",
  "oklch(0.56 0.09 170)",
] as const;

export const CATEGORIES = [
  { id: "mobler", label: "Møbler" },
  { id: "farger", label: "Farger" },
  { id: "losninger", label: "Løsninger" },
  { id: "annet", label: "Annet" },
] as const;

export const NOTIFICATION_TYPES = [
  { id: "task_new", label: "Nytt gjøremål" },
  { id: "task_done", label: "Gjøremål fullført" },
  { id: "topic_new", label: "Nytt drøftingstema" },
  { id: "proposal_new", label: "Nytt forslag" },
  { id: "comment_new", label: "Ny kommentar" },
  { id: "topic_decided", label: "Forslag valgt" },
  { id: "shopping_new", label: "Nye varer på handlelisten" },
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]["id"];

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? "Annet";
}
