import { z } from "zod";
import { q } from "./db.server";
import type { Design } from "./types";

const point = z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]);
export const scaleSchema = z.object({ a: point, b: point, meters: z.number().min(0.3).max(100) });
export const paintSchema = z.object({ hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), label: z.string().max(60) });
export const furnitureSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      type: z.string().min(1).max(40),
      x: z.number().min(-10).max(110),
      y: z.number().min(-10).max(110),
      rot: z.number().min(-1000).max(1000),
    }),
  )
  .max(200);

// Stored as JSON text; anything unreadable falls back to an empty design instead of failing the page.
const stored = z.object({
  scale: scaleSchema.nullable().catch(null),
  ceiling: z.number().min(1.8).max(6).catch(2.4),
  walls: z.record(z.string(), paintSchema).catch({}),
  furniture: furnitureSchema.catch([]),
});

export async function loadDesign(homeId: string): Promise<Design> {
  const rows = await q<{ data: string }>(`select data from floorplan_design where home_id = $1`, [homeId]);
  let raw: unknown = {};
  try {
    raw = JSON.parse(rows[0]?.data ?? "{}");
  } catch {
    raw = {};
  }
  return stored.parse(raw && typeof raw === "object" ? raw : {});
}

export async function storeDesign(homeId: string, design: Design): Promise<void> {
  await q(
    `insert into floorplan_design (home_id, data) values ($1, $2) on conflict (home_id) do update set data = excluded.data`,
    [homeId, JSON.stringify(design)],
  );
}
