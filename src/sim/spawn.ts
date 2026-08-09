import { TAU } from "../core/math.ts";
import { pick, pickWeighted, rand, randRange } from "../core/rng.ts";
import {
  BOSS_SCHEDULE,
  ENEMIES,
  availableKinds,
  eliteChance,
  maxAlive,
  spawnRate,
} from "../content/enemies.ts";
import type { Enemy, World } from "../core/types.ts";
import { spawnEnemyAt } from "./combat.ts";
import { banner, burst, shake } from "./factory.ts";

// The spawn director. It decides what arrives, from where, and when the run
// stops being a warm-up.

/**
 * Radius at which new enemies appear: always just past the corner of the
 * window, so nothing is ever seen popping into existence, whatever the aspect
 * ratio.
 */
const ringMin = (w: World): number =>
  Math.hypot(w.view.halfW, w.view.halfH) + 40;

const ringPoint = (w: World): { x: number; y: number } => {
  const a = randRange(w.rng, 0, TAU);
  const lo = ringMin(w);
  const d = randRange(w.rng, lo, lo + 50);
  return { x: w.player.x + Math.cos(a) * d, y: w.player.y + Math.sin(a) * d };
};

const makeElite = (e: Enemy): void => {
  e.elite = true;
  e.maxHp *= 6.5;
  e.hp = e.maxHp;
  e.r *= 1.45;
  e.touchDmg *= 1.3;
  e.xp *= 4;
  e.speed *= 0.88;
};

const spawnOne = (w: World): void => {
  const kinds = availableKinds(w.time);
  if (kinds.length === 0) return;
  // Older enemy kinds fade out of the mix so minute nine is not full of rats.
  const def = pickWeighted(w.rng, kinds, 1, (k) => {
    const age = w.time - k.from;
    const ramp = Math.min(1, age / 25);
    const decay = k.from === 0 ? Math.max(0.25, 1 - w.time / 420) : 1;
    return k.weight * ramp * decay;
  })[0];
  if (!def) return;
  const p = ringPoint(w);
  const e = spawnEnemyAt(w, def.kind, p.x, p.y);
  if (rand(w.rng) < eliteChance(w.time)) makeElite(e);
};

/** A themed formation, so the pressure arrives in shapes and not only as noise. */
const runWave = (w: World): void => {
  const kinds = availableKinds(w.time);
  if (kinds.length === 0) return;
  const def = pick(w.rng, kinds);
  const style = pick(w.rng, ["ring", "wall", "swarm"] as const);
  const count = Math.min(46, 12 + Math.floor(w.time / 22));

  if (style === "ring") {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const d = randRange(w.rng, ringMin(w), ringMin(w) + 30);
      spawnEnemyAt(w, def.kind, w.player.x + Math.cos(a) * d, w.player.y + Math.sin(a) * d);
    }
  } else if (style === "wall") {
    const a = randRange(w.rng, 0, TAU);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    for (let i = 0; i < count; i++) {
      const t = (i / count - 0.5) * 520;
      const d = ringMin(w);
      spawnEnemyAt(w, def.kind, w.player.x + nx * d - ny * t, w.player.y + ny * d + nx * t);
    }
  } else {
    const a = randRange(w.rng, 0, TAU);
    for (let i = 0; i < count; i++) {
      const aa = a + randRange(w.rng, -0.5, 0.5);
      const d = randRange(w.rng, ringMin(w), ringMin(w) + 90);
      spawnEnemyAt(w, def.kind, w.player.x + Math.cos(aa) * d, w.player.y + Math.sin(aa) * d);
    }
  }
};

const spawnBoss = (w: World, index: number): void => {
  const entry = BOSS_SCHEDULE[index];
  if (!entry) return;
  const a = randRange(w.rng, 0, TAU);
  const d = ringMin(w) * 0.8;
  const e = spawnEnemyAt(w, "boss", w.player.x + Math.cos(a) * d, w.player.y + Math.sin(a) * d);
  const def = ENEMIES.boss;
  e.boss = true;
  e.maxHp = def.hp * entry.hpMul * (1 + w.time / 500);
  e.hp = e.maxHp;
  e.touchDmg = def.touchDmg * (1 + w.time / 400);
  e.gold = def.gold * (index + 1);
  e.xp = def.xp * (index + 1);
  w.bossAlive = true;
  banner(w, entry.name, "The floor goes quiet", entry.color);
  burst(w, e.x, e.y, 60, entry.color, { speed: 200, size: 3, life: 1.2 });
  shake(w, 10);
};

export const bossIndexDue = (w: World): number => {
  for (let i = 0; i < BOSS_SCHEDULE.length; i++) {
    if (w.waveIndex <= i && w.time >= BOSS_SCHEDULE[i]!.at) return i;
  }
  return -1;
};

export const stepSpawner = (w: World, dt: number): void => {
  // Boss fights suspend the ordinary flow, which is what makes them feel like
  // an event rather than one more enemy.
  const due = bossIndexDue(w);
  if (due >= 0 && !w.bossAlive) {
    w.waveIndex = due + 1;
    spawnBoss(w, due);
    return;
  }

  const alive = w.enemies.length;
  const cap = maxAlive(w.time) * (w.bossAlive ? 0.45 : 1);
  w.spawnAcc += spawnRate(w.time) * dt * (w.bossAlive ? 0.35 : 1);
  while (w.spawnAcc >= 1) {
    w.spawnAcc -= 1;
    if (w.enemies.length < cap) spawnOne(w);
  }

  w.bossTimer -= dt;
  if (w.bossTimer <= 0 && !w.bossAlive && w.time > 30) {
    w.bossTimer = Math.max(18, 42 - w.time * 0.02);
    if (alive < cap * 0.9) runWave(w);
  }
};

/**
 * Enemies left far behind are moved to the far side instead of deleted, so the
 * crowd in front of the player stays dense however long they run in one line.
 */
export const recycleStragglers = (w: World): void => {
  const p = w.player;
  for (const e of w.enemies) {
    if (e.boss || e.elite) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const far = ringMin(w) * 2;
    if (dx * dx + dy * dy < far * far) continue;
    const a = Math.atan2(dy, dx) + Math.PI + randRange(w.rng, -0.6, 0.6);
    const d = randRange(w.rng, ringMin(w), ringMin(w) + 50);
    e.x = p.x + Math.cos(a) * d;
    e.y = p.y + Math.sin(a) * d;
    e.spawnFade = 0.3;
  }
};
