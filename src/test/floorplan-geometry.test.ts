import { describe, expect, it } from "vitest";
import { joinRoomWalls, modelFrame, modelTransform, modelWallSegments, polygonArea, snapToWall, standPoint, wallPieces } from "@/lib/floorplan-geometry";
import type { Point } from "@/lib/types";
const identity = (p: Point) => p;
const room = (id: string, polygon: Point[]) => ({ id, name: id, color: "red", polygon });
describe("simple 3D floor plan", () => {
  it("moves both facing walls and floors to the middle without changing saved coordinates", () => {
    const rooms = [room("a", [[0, 0], [4, 0], [4, 4], [0, 4]]), room("b", [[4.4, 0], [8, 0], [8, 4], [4.4, 4]])];
    const original = structuredClone(rooms);
    const joined = joinRoomWalls(rooms);
    expect(joined[0]?.polygon?.[1]?.[0]).toBeCloseTo(4.2);
    expect(joined[0]?.polygon?.[2]?.[0]).toBeCloseTo(4.2);
    expect(joined[1]?.polygon?.[0]?.[0]).toBeCloseTo(4.2);
    expect(joined[1]?.polygon?.[3]?.[0]).toBeCloseTo(4.2);
    expect(rooms).toEqual(original);
    expect(modelWallSegments(joined)).toHaveLength(7);
  });
  it("joins one long wall to two shorter walls at a T junction", () => {
    const joined = joinRoomWalls([room("a", [[0, 0], [4, 0], [4, 8], [0, 8]]), room("b", [[4.4, 0], [8, 0], [8, 3.8], [4.4, 3.8]]), room("c", [[4.4, 4.2], [8, 4.2], [8, 8], [4.4, 8]])]);
    expect(joined[0]?.polygon?.[1]).toEqual([4.2, 0]);
    expect(joined[1]?.polygon?.[2]).toEqual([8, 4]);
    expect(joined[2]?.polygon?.[0]).toEqual([4.2, 4]);
    const shared = modelWallSegments(joined).filter((s) => Math.abs(s.start[0] - 4.2) < 0.001 && Math.abs(s.end[0] - 4.2) < 0.001);
    expect(shared).toHaveLength(2);
  });
  it("keeps larger gaps, exterior edges and narrow rooms intact", () => {
    const rooms = [room("a", [[0, 0], [4, 0], [4, 4], [0, 4]]), room("b", [[4.8, 0], [8, 0], [8, 4], [4.8, 4]]), room("narrow", [[10, 0], [10.3, 0], [10.3, 4], [10, 4]])];
    expect(joinRoomWalls(rooms)).toEqual(rooms);
  });
  it("joins slightly slanted facing walls, including opposite polygon winding", () => {
    const joined = joinRoomWalls([room("a", [[0, 0], [4, 0], [4, 4], [0, 4]]), room("b", [[4.4, 4], [8, 4], [8, 0], [4.3, 0]])]);
    expect(joined[0]?.polygon?.[1]?.[0]).toBeCloseTo(4.15, 2);
    expect(joined[1]?.polygon?.[0]?.[0]).toBeCloseTo(4.2);
    expect(joined[1]?.polygon?.[3]?.[0]).toBeCloseTo(4.15, 2);
    expect(joined[0]?.polygon?.[1]).toEqual(joined[1]?.polygon?.[3]);
    expect(joined[0]?.polygon?.[2]).toEqual(joined[1]?.polygon?.[0]);
  });
  it("still cuts the door opening after the walls meet in the middle", () => {
    const joined = joinRoomWalls([room("a", [[0, 0], [4, 0], [4, 4], [0, 4]]), room("b", [[4.4, 0], [8, 0], [8, 4], [4.4, 4]])]);
    const poly = joined[0]!.polygon!;
    const pieces = wallPieces(poly[1]!, poly[2]!, [{ start: [4, 1], end: [4, 2] }], identity);
    expect(pieces).toHaveLength(3);
    expect(pieces[1]?.bottom).toBe(2.1);
    expect(pieces[1]?.start).toEqual([4.2, 1]);
    expect(pieces[1]?.end).toEqual([4.2, 2]);
  });
  it("preserves the image aspect ratio rather than stretching rooms to squares", () => {
    const transform = modelTransform({ fileId: "f", width: 2000, height: 1000 }, [{ id: "r", name: "Stue", color: "red", polygon: [[0, 0], [100, 0], [100, 100], [0, 100]] }]);
    expect(transform([0, 0])).toEqual([-6, -3]);
    expect(transform([100, 100])).toEqual([6, 3]);
  });
  it("leaves an opening between door endpoints and only a lintel above, without door swing", () => {
    const pieces = wallPieces([0, 0], [10, 0], [{ start: [4, 0.1], end: [6, 0.1] }], identity);
    expect(pieces).toEqual([
      { start: [0, 0], end: [4, 0], bottom: 0, height: 2.4 },
      { start: [4, 0], end: [6, 0], bottom: 2.1, height: 2.4 - 2.1 },
      { start: [6, 0], end: [10, 0], bottom: 0, height: 2.4 },
    ]);
  });
  it("does not cut unrelated walls far from the door", () => {
    expect(wallPieces([0, 0], [10, 0], [{ start: [4, 2], end: [6, 2] }], identity)).toEqual([{ start: [0, 0], end: [10, 0], bottom: 0, height: 2.4 }]);
  });
  it("merges overlapping door openings, even when endpoints are reversed", () => {
    const pieces = wallPieces([0, 0], [10, 0], [{ start: [6, 0], end: [4, 0] }, { start: [5, 0], end: [7, 0] }], identity, 0.65);
    expect(pieces).toEqual([{ start: [0, 0], end: [4, 0], bottom: 0, height: 0.65 }, { start: [7, 0], end: [10, 0], bottom: 0, height: 0.65 }]);
  });
});

describe("real scale and furniture", () => {
  const plan = { fileId: "f", width: 2000, height: 1000 };
  const rooms = [room("a", [[10, 10], [30, 10], [30, 50], [10, 50]])];
  it("turns one measured wall into metres for the whole model", () => {
    // The 40 percent tall wall is measured to 4 m; the image is twice as wide as it is tall.
    const frame = modelFrame(plan, rooms, { a: [10, 10], b: [10, 50], meters: 4 });
    expect(frame.calibrated).toBe(true);
    const model = (rooms[0]?.polygon ?? []).map(frame.toModel);
    expect(Math.abs((model[2]?.[1] ?? 0) - (model[1]?.[1] ?? 0))).toBeCloseTo(4);
    expect(Math.abs((model[1]?.[0] ?? 0) - (model[0]?.[0] ?? 0))).toBeCloseTo(4);
    expect(polygonArea(model)).toBeCloseTo(16);
    const back = frame.toPlan(model[2] ?? [0, 0]);
    expect(back[0]).toBeCloseTo(30);
    expect(back[1]).toBeCloseTo(50);
  });
  it("stays illustrative without a measured wall", () => {
    const frame = modelFrame(plan, rooms, null);
    expect(frame.calibrated).toBe(false);
    expect(frame.size).toBeCloseTo(12);
  });
  it("rests furniture against a nearby wall with its back to it, and leaves it free in the middle", () => {
    const square: Point[] = [[0, 0], [4, 0], [4, 4], [0, 4]];
    const snapped = snapToWall([2.02, 0.5], 0.6, [square]);
    expect(snapped?.pos[0]).toBeCloseTo(2);
    expect(snapped?.pos[1]).toBeCloseTo(0.39);
    // rot 0 means the front faces +z, away from the wall at z = 0.
    expect(Math.abs(snapped?.rot ?? 1)).toBeCloseTo(0);
    expect(snapToWall([2, 2], 0.6, [square])).toBeNull();
    expect(snapToWall([9, 9], 0.6, [square])).toBeNull();
  });
  it("finds a place to stand inside an L-shaped room", () => {
    const l: Point[] = [[0, 0], [1, 0], [1, 5], [6, 5], [6, 6], [0, 6]];
    const [x, y] = standPoint(l);
    expect(x > 0 && x < 6 && y > 0 && y < 6 && (x < 1 || y > 5)).toBe(true);
  });
});
