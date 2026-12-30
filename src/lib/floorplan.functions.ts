import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { returnScan, takeScan, unlockAi } from "./ai-quota.server";
import { requireMember } from "./auth.server";
import { COLORS } from "./constants";
import { newId, q } from "./db.server";
import { furnitureSchema, loadDesign, paintSchema, scaleSchema, storeDesign } from "./design.server";
import { scanFloorplan, type ScanResult } from "./floorplan.server";
import type { DoorOpening, Floorplan } from "./types";

const id = z.string().min(1).max(64);
const polygon = z.array(z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)])).min(3).max(40);

export const getFloorplan = createServerFn({ method: "GET" }).handler(async (): Promise<Floorplan | null> => {
  const me = await requireMember();
  const rows = await q<{ file_id: string; width: number; height: number }>(
    `select file_id, width, height from floorplans where home_id = $1 order by created_at desc limit 1`,
    [me.homeId],
  );
  const r = rows[0];
  if (!r) return null;
  const openings = await q<{ doors: string }>(`select doors from floorplan_openings where home_id = $1`, [me.homeId]);
  const doors = JSON.parse(openings[0]?.doors ?? "[]") as DoorOpening[];
  return { fileId: r.file_id, width: r.width, height: r.height, doors, design: await loadDesign(me.homeId) };
});

export const scanFloorplanFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ fileId: id }).parse(d))
  .handler(async ({ data }): Promise<ScanResult> => {
    const me = await requireMember();
    if (!(await takeScan(me.homeId))) return { ok: false, reason: "limit" };
    const result = await scanFloorplan(me.homeId, data.fileId);
    // A reading that gave nothing does not use up the home's quota.
    if (!result.ok) await returnScan(me.homeId);
    return result;
  });

export const unlockAiFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    return unlockAi(me.homeId, data.code);
  });

export const saveFloorplan = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        fileId: id,
        width: z.number().int().min(1).max(20000),
        height: z.number().int().min(1).max(20000),
        doors: z.array(z.object({ start: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]), end: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]) })).max(120).default([]),
        rooms: z.array(z.object({ id: id.nullable(), name: z.string().trim().min(1).max(60), polygon })).max(60),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    const file = await q(`select 1 from files where id = $1 and home_id = $2`, [data.fileId, me.homeId]);
    if (file.length === 0) throw new Error("Plantegningen finnes ikke");
    const before = await q<{ file_id: string }>(`select file_id from floorplans where home_id = $1`, [me.homeId]);
    if (before[0] && before[0].file_id !== data.fileId) {
      // A new drawing has other proportions: the measured wall and furniture positions no longer fit.
      const design = await loadDesign(me.homeId);
      await storeDesign(me.homeId, { ...design, scale: null, furniture: [] });
    }
    await q(`delete from floorplans where home_id = $1`, [me.homeId]);
    await q(`insert into floorplans (id, home_id, file_id, width, height) values ($1, $2, $3, $4, $5)`, [
      newId(),
      me.homeId,
      data.fileId,
      data.width,
      data.height,
    ]);
    await q(`insert into floorplan_openings (home_id, doors) values ($1, $2) on conflict (home_id) do update set doors = excluded.doors`, [me.homeId, JSON.stringify(data.doors)]);
    // Rooms that are no longer drawn keep their tasks; only their area on the plan is removed.
    await q(`update rooms set polygon = null where home_id = $1`, [me.homeId]);
    const count = await q<{ n: number }>(`select count(*)::int as n from rooms where home_id = $1`, [me.homeId]);
    let n = count[0]?.n ?? 0;
    for (const room of data.rooms) {
      const poly = JSON.stringify(room.polygon);
      if (room.id) {
        await q(`update rooms set name = $1, polygon = $2 where id = $3 and home_id = $4`, [
          room.name,
          poly,
          room.id,
          me.homeId,
        ]);
      } else {
        await q(`insert into rooms (id, home_id, name, color, polygon) values ($1, $2, $3, $4, $5)`, [
          newId(),
          me.homeId,
          room.name,
          COLORS[n % COLORS.length] ?? COLORS[0],
          poly,
        ]);
        n += 1;
      }
    }
    return { ok: true };
  });

export const saveScale = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ scale: scaleSchema, ceiling: z.number().min(1.8).max(6) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const design = await loadDesign(me.homeId);
    await storeDesign(me.homeId, { ...design, scale: data.scale, ceiling: data.ceiling });
    return { ok: true };
  });

export const saveWallPaint = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ roomId: id, paint: paintSchema.nullable() }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const room = await q(`select 1 from rooms where id = $1 and home_id = $2`, [data.roomId, me.homeId]);
    if (room.length === 0) throw new Error("Rommet finnes ikke");
    const design = await loadDesign(me.homeId);
    const walls = { ...design.walls };
    if (data.paint) walls[data.roomId] = data.paint;
    else delete walls[data.roomId];
    await storeDesign(me.homeId, { ...design, walls });
    return { ok: true };
  });

export const saveFurniture = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ items: furnitureSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const design = await loadDesign(me.homeId);
    await storeDesign(me.homeId, { ...design, furniture: data.items });
    return { ok: true };
  });
