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

// Five percent of the illustrative 12-unit span; never interpreted as metres.
export const WALL_JOIN_DISTANCE = 0.6;
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
interface Edge { room: number; a: Point; b: Point; normal: Point; offset: number; length: number }

/** Presentation only: nearby, facing walls share a centre line. Input rooms are untouched. */
export function joinRoomWalls(rooms: Room[]): Room[] {
  const edges: Edge[] = [];
  const byRoom = rooms.map((room, ri) => {
    const poly = room.polygon ?? [];
    const area = poly.reduce((sum, a, i) => {
      const b = poly[(i + 1) % poly.length];
      return sum + (b ? a[0] * b[1] - b[0] * a[1] : 0);
    }, 0);
    return poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length] ?? a;
      const delta = sub(b, a), length = Math.hypot(...delta);
      const sign = area >= 0 ? 1 : -1;
      const normal: Point = length > 0 ? [-delta[1] / length * sign, delta[0] / length * sign] : [0, 0];
      const index = edges.length;
      edges.push({ room: ri, a, b, normal, offset: dot(normal, a), length });
      return index;
    });
  });
  const parents = edges.map((_, i) => i);
  const root = (i: number): number => {
    while (parents[i] !== i && parents[i] !== undefined) i = parents[i]!;
    return i;
  };
  edges.forEach((a, i) => {
    if (a.length < 0.08) return;
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (!b || a.room === b.room || b.length < 0.08 || dot(a.normal, b.normal) > -0.995) continue;
      // Require overlapping wall lengths, not merely nearby corners.
      const tangent: Point = [-a.normal[1], a.normal[0]];
      const aa = [dot(tangent, a.a), dot(tangent, a.b)].sort((x, y) => x - y);
      const bb = [dot(tangent, b.a), dot(tangent, b.b)].sort((x, y) => x - y);
      if (Math.min(aa[1]!, bb[1]!) - Math.max(aa[0]!, bb[0]!) < 0.08) continue;
      const d1 = dot(a.normal, sub(b.a, a.a)), d2 = dot(a.normal, sub(b.b, a.a));
      if (Math.max(Math.abs(d1), Math.abs(d2)) > WALL_JOIN_DISTANCE) continue;
      parents[root(j)] = root(i);
    }
  });
  const lines = edges.map((e) => ({ normal: e.normal, offset: e.offset }));
  const groups = new Map<number, number[]>();
  edges.forEach((_, i) => { const r = root(i); groups.set(r, [...(groups.get(r) ?? []), i]); });
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const leader = ids.reduce((a, b) => edges[a]!.length >= edges[b]!.length ? a : b);
    const reference = edges[leader]!.normal;
    const sum: Point = [0, 0];
    ids.forEach((i) => {
      const n = edges[i]!.normal, sign = dot(n, reference) < 0 ? -1 : 1;
      sum[0] += n[0] * sign; sum[1] += n[1] * sign;
    });
    const size = Math.hypot(...sum);
    const normal: Point = [sum[0] / size, sum[1] / size];
    const offsets = ids.flatMap((i) => [dot(normal, edges[i]!.a), dot(normal, edges[i]!.b)]);
    const lo = Math.min(...offsets), hi = Math.max(...offsets);
    // Do not let a chain of small gaps pull a wall across a large distance.
    if (hi - lo > WALL_JOIN_DISTANCE) continue;
    const offset = (lo + hi) / 2;
    ids.forEach((i) => { lines[i] = { normal, offset }; });
  }
  return rooms.map((room, ri) => {
    const ids = byRoom[ri] ?? [];
    if (!room.polygon) return { ...room };
    const polygon = room.polygon.map((p, i): Point => {
      const a = lines[ids[(i + ids.length - 1) % ids.length]!]!, b = lines[ids[i]!]!;
      const det = a.normal[0] * b.normal[1] - a.normal[1] * b.normal[0];
      if (Math.abs(det) < 0.001) {
        const shift = b.offset - dot(b.normal, p);
        return [p[0] + b.normal[0] * shift, p[1] + b.normal[1] * shift];
      }
      const next: Point = [(a.offset * b.normal[1] - a.normal[1] * b.offset) / det, (a.normal[0] * b.offset - a.offset * b.normal[0]) / det];
      return Math.hypot(...sub(next, p)) <= WALL_JOIN_DISTANCE ? [next[0] + 0, next[1] + 0] : [...p];
    });
    return { ...room, polygon };
  });
}

/** Split at T-junctions before deduplication, so a long wall and two short walls draw once. */
export function modelWallSegments(rooms: Room[]): { start: Point; end: Point }[] {
  const vertices = rooms.flatMap((r) => r.polygon ?? []);
  const seen = new Set<string>();
  return rooms.flatMap((r) => (r.polygon ?? []).flatMap((a, i, poly) => {
    const b = poly[(i + 1) % poly.length];
    if (!b) return [];
    const delta = sub(b, a), length = Math.hypot(...delta);
    if (length < 0.01) return [];
    const cuts = [0, 1];
    for (const p of vertices) {
      const t = dot(sub(p, a), delta) / (length * length);
      const distance = Math.abs((p[0] - a[0]) * delta[1] - (p[1] - a[1]) * delta[0]) / length;
      if (t > 0 && t < 1 && distance < 0.001) cuts.push(t);
    }
    cuts.sort((x, y) => x - y);
    return cuts.flatMap((t, j) => {
      const end = cuts[j + 1];
      if (end === undefined || (end - t) * length < 0.01) return [];
      const at = (n: number): Point => [a[0] + delta[0] * n, a[1] + delta[1] * n];
      const start = at(t), finish = at(end);
      const key = [start, finish].map((p) => p.map((v) => v.toFixed(3)).join(",")).sort().join("|");
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ start, end: finish }];
    });
  }));
}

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
