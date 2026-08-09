import type { Enemy } from "../core/types.ts";

// A uniform spatial hash, rebuilt from scratch every frame.
//
// Late in a run there are around 340 enemies alive. Checking every enemy
// against every other enemy for crowd separation is 115,600 pairs per frame,
// which is the single most expensive thing the simulation could do. Bucketing
// by cell first cuts that to the handful of neighbours actually nearby.

export type Grid = {
  cell: number;
  map: Map<number, Enemy[]>;
};

const OFFSET = 4096;
const STRIDE = 8192;

const key = (cx: number, cy: number): number => (cx + OFFSET) * STRIDE + (cy + OFFSET);

export const buildGrid = (enemies: Enemy[], cell: number): Grid => {
  const map = new Map<number, Enemy[]>();
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const k = key(Math.floor(e.x / cell), Math.floor(e.y / cell));
    const bucket = map.get(k);
    if (bucket) bucket.push(e);
    else map.set(k, [e]);
  }
  return { cell, map };
};

/**
 * Appends every enemy in the cells overlapping the given circle into `out`.
 * The caller supplies the array so a hot loop can reuse one allocation.
 */
export const queryInto = (g: Grid, x: number, y: number, r: number, out: Enemy[]): Enemy[] => {
  out.length = 0;
  const c = g.cell;
  const x0 = Math.floor((x - r) / c);
  const x1 = Math.floor((x + r) / c);
  const y0 = Math.floor((y - r) / c);
  const y1 = Math.floor((y + r) / c);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const bucket = g.map.get(key(cx, cy));
      if (!bucket) continue;
      for (const e of bucket) out.push(e);
    }
  }
  return out;
};
