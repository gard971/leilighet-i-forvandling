import { describe, expect, it } from "vitest";
import { modelTransform, wallPieces } from "@/lib/floorplan-geometry";
import type { Point } from "@/lib/types";
const identity = (p: Point) => p;
describe("simple 3D floor plan", () => {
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
