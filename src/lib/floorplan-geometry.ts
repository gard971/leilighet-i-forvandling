import type { DoorOpening, Floorplan, Point, Room } from "./types";

/** Illustrative scale only: the longest occupied dimension is 12 units, not measured metres. */
export function modelTransform(plan: Floorplan, rooms: Room[]) {
  const pts = rooms.flatMap((r) => r.polygon ?? []);
  const ratio = plan.width / plan.height;
  const xs = pts.map(([x]) => x * ratio);
  const ys = pts.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = 12 / Math.max(maxX - minX, maxY - minY, 1);
  return ([x, y]: Point): Point => [(x * ratio - (minX + maxX) / 2) * scale, (y - (minY + maxY) / 2) * scale];
}

export interface WallPiece { start: Point; end: Point; bottom: number; height: number }

/** Project door endpoints onto a nearby wall, merge overlaps and leave a lintel (no swing). */
export function wallPieces(a: Point, b: Point, doors: DoorOpening[], transform: (p: Point) => Point, height = 2.4): WallPiece[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (length < 0.01) return [];
  const project = (p: Point) => {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length * length);
    return { t, distance: Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length };
  };
  const intervals = doors.flatMap((d): Point[] => {
    const p = project(transform(d.start)), q = project(transform(d.end));
    if (p.distance > 0.3 || q.distance > 0.3) return [];
    const lo = Math.max(0, Math.min(p.t, q.t)), hi = Math.min(1, Math.max(p.t, q.t));
    return (hi - lo) * length > 0.08 ? [[lo, hi]] : [];
  }).sort((p, q) => p[0] - q[0]);
  const merged: Point[] = [];
  for (const interval of intervals) {
    const prev = merged.at(-1);
    if (prev && interval[0] <= prev[1]) prev[1] = Math.max(prev[1], interval[1]);
    else merged.push([...interval]);
  }
  const at = (t: number): Point => [a[0] + dx * t, a[1] + dy * t];
  const pieces: WallPiece[] = [];
  let cursor = 0;
  for (const [lo, hi] of merged) {
    if (lo > cursor) pieces.push({ start: at(cursor), end: at(lo), bottom: 0, height });
    const doorHeight = Math.min(2.1, height);
    if (height > doorHeight) pieces.push({ start: at(lo), end: at(hi), bottom: doorHeight, height: height - doorHeight });
    cursor = hi;
  }
  if (cursor < 1) pieces.push({ start: at(cursor), end: b, bottom: 0, height });
  return pieces;
}
