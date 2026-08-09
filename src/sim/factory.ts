import { TAU, dist2 } from "../core/math.ts";
import { rand, randRange } from "../core/rng.ts";
import type {
  Enemy,
  Hazard,
  HazardKind,
  PickupKind,
  ProjKind,
  Projectile,
  World,
} from "../core/types.ts";

// Entity constructors. Everything that enters the world goes through one of
// these, so defaults live in exactly one place per entity kind.

export type ProjOpts = Partial<Projectile> & { x: number; y: number };

export const spawnProjectile = (w: World, kind: ProjKind, o: ProjOpts): Projectile => {
  const p: Projectile = {
    x: o.x,
    y: o.y,
    vx: o.vx ?? 0,
    vy: o.vy ?? 0,
    r: o.r ?? 6,
    dmg: o.dmg ?? 10,
    life: o.life ?? 2,
    maxLife: o.life ?? 2,
    pierce: o.pierce ?? 0,
    kind,
    color: o.color ?? "#ffb347",
    rot: o.rot ?? 0,
    spin: o.spin ?? 0,
    knockback: o.knockback ?? 40,
    hostile: o.hostile ?? false,
    hit: new Set<number>(),
    rehit: o.rehit ?? 0,
    rehitAcc: 0,
    homing: o.homing ?? 0,
    chain: o.chain ?? 0,
    splitOnKill: o.splitOnKill ?? 0,
    burn: o.burn ?? 0,
    slow: o.slow ?? 0,
    freeze: o.freeze ?? 0,
    trail: o.trail ?? 0,
    orbit: o.orbit,
    scorchAcc: 0,
  };
  w.projectiles.push(p);
  return p;
};

export type HazardOpts = Partial<Hazard> & { x: number; y: number; r: number };

export const spawnHazard = (w: World, kind: HazardKind, o: HazardOpts): Hazard => {
  const h: Hazard = {
    x: o.x,
    y: o.y,
    r: o.r,
    targetR: o.targetR ?? o.r,
    dmg: o.dmg ?? 10,
    life: o.life ?? 0.4,
    maxLife: o.life ?? 0.4,
    tick: o.tick ?? 0.35,
    acc: 0,
    kind,
    color: o.color ?? "#74d8f2",
    slow: o.slow ?? 0,
    freeze: o.freeze ?? 0,
    burn: o.burn ?? 0,
    knockback: o.knockback ?? 0,
    seed: o.seed ?? Math.floor(rand(w.rng) * 65535),
    arc: o.arc,
    chain: o.chain ?? 0,
    seen: o.seen ?? new Set<number>(),
    spread: o.spread ?? 0,
  };
  w.hazards.push(h);
  return h;
};

export const spawnPickup = (
  w: World,
  kind: PickupKind,
  x: number,
  y: number,
  value: number,
  tier = 0,
): void => {
  const a = randRange(w.rng, 0, TAU);
  const sp = randRange(w.rng, 20, 55);
  w.pickups.push({
    x,
    y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    kind,
    value,
    tier,
    life: kind === "gem" || kind === "chest" ? 1e9 : 26,
    // A chest is the single biggest reward in the game, so it comes to the
    // player from wherever it dropped rather than being missable.
    pulled: kind === "chest",
    bob: randRange(w.rng, 0, TAU),
    age: 0,
  });
};

export const burst = (
  w: World,
  x: number,
  y: number,
  count: number,
  color: string,
  opts: { speed?: number; size?: number; life?: number; grav?: number } = {},
): void => {
  // Particles are the first thing to sacrifice when the screen is busy, so the
  // count is trimmed once the pool is already large.
  const budget = w.particles.length > 900 ? Math.ceil(count * 0.35) : count;
  const speed = opts.speed ?? 90;
  for (let i = 0; i < budget; i++) {
    const a = randRange(w.rng, 0, TAU);
    const s = randRange(w.rng, speed * 0.3, speed);
    const life = randRange(w.rng, 0.18, 0.5) * (opts.life ?? 1);
    w.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life,
      maxLife: life,
      size: (opts.size ?? 2) * randRange(w.rng, 0.7, 1.4),
      color,
      drag: 3.2,
      grav: opts.grav ?? 0,
    });
  }
};

export const floatText = (
  w: World,
  x: number,
  y: number,
  text: string,
  color: string,
  size = 13,
): void => {
  if (w.texts.length > 90) w.texts.shift();
  w.texts.push({ x, y, vy: -34, life: 0.75, text, color, size });
};

export const shake = (w: World, amount: number): void => {
  w.cam.shake = Math.min(14, Math.max(w.cam.shake, amount));
  w.cam.shakeT = 0.28;
};

export const banner = (w: World, text: string, sub: string, color: string): void => {
  w.banners.push({ text, sub, life: 3.2, color });
};

// --- Queries ---------------------------------------------------------------

export const nearestEnemy = (
  w: World,
  x: number,
  y: number,
  maxDist = 1e9,
  exclude?: Set<number>,
): Enemy | null => {
  let best: Enemy | null = null;
  let bestD = maxDist * maxDist;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    if (exclude?.has(e.id)) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
};

/** Enemies within the visible area, used by weapons that pick screen targets. */
export const onscreenEnemies = (w: World, halfW: number, halfH: number): Enemy[] => {
  const out: Enemy[] = [];
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    if (Math.abs(e.x - w.cam.x) < halfW && Math.abs(e.y - w.cam.y) < halfH) out.push(e);
  }
  return out;
};

export const makeParticleRing = (
  w: World,
  x: number,
  y: number,
  radius: number,
  count: number,
  color: string,
  outward: number,
): void => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rand(w.rng) * 0.2;
    const life = randRange(w.rng, 0.25, 0.55);
    w.particles.push({
      x: x + Math.cos(a) * radius,
      y: y + Math.sin(a) * radius,
      vx: Math.cos(a) * outward,
      vy: Math.sin(a) * outward,
      life,
      maxLife: life,
      size: randRange(w.rng, 1.5, 3),
      color,
      drag: 2.4,
      grav: 0,
    });
  }
};
