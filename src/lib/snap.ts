import type { Point } from "./types";

/** How close (in percent of the plan) a corner must be before it straightens. */
export const SNAP_DISTANCE = 1.5;

/**
 * Straightens a dragged corner against its neighbours: when it is nearly straight above/below
 * or beside one of them, it takes that neighbour's x or y. Each axis snaps on its own, to the
 * closest neighbour.
 */
export function snapCorner(point: Point, neighbours: Point[], distance: number): Point {
  let [x, y] = point;
  let bestX = distance;
  let bestY = distance;
  for (const [nx, ny] of neighbours) {
    const dx = Math.abs(point[0] - nx);
    const dy = Math.abs(point[1] - ny);
    if (dx <= bestX) {
      bestX = dx;
      x = nx;
    }
    if (dy <= bestY) {
      bestY = dy;
      y = ny;
    }
  }
  return [x, y];
}
