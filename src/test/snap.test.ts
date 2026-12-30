import { describe, expect, it } from "vitest";
import { snapCorner } from "@/lib/snap";

describe("corner snapping in the floor plan editor", () => {
  it("lines a corner up with both neighbours when it gets close", () => {
    // previous corner straight above, next corner straight to the left
    expect(snapCorner([60.8, 39.4], [[60, 10], [20, 40]], 1.5)).toEqual([60, 40]);
  });

  it("snaps only the axis that is close", () => {
    expect(snapCorner([60.8, 33], [[60, 10], [20, 40]], 1.5)).toEqual([60, 33]);
  });

  it("leaves the corner alone when it is far from both neighbours", () => {
    expect(snapCorner([55, 30], [[60, 10], [20, 40]], 1.5)).toEqual([55, 30]);
  });

  it("picks the closest neighbour when both are within reach", () => {
    expect(snapCorner([50.4, 80], [[50, 10], [51.2, 40]], 1.5)).toEqual([50, 80]);
  });
});
