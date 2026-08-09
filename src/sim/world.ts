import { makeRng } from "../core/rng.ts";
import { PASSIVE_BY_ID, PASSIVES } from "../content/passives.ts";
import { META_BY_ID, UNLOCKS } from "../content/meta.ts";
import { STARTER_WEAPONS, WEAPON_BY_ID } from "../content/weapons.ts";
import { baseStats, type MetaSave, type Player, type Stats, type World } from "../core/types.ts";
import { randRange } from "../core/rng.ts";

// World construction and the derived-stat pipeline. Player stats are never
// edited in place by an upgrade: they are recomputed from base + meta + passives
// whenever something changes, so no bonus can be applied twice.

export const xpForLevel = (level: number): number =>
  Math.floor(5 + level * 3 + Math.pow(level, 1.6) * 1.9);

const applyMod = (into: Stats, mod: Partial<Stats>, times: number): void => {
  const bag = into as unknown as Record<string, number>;
  for (const [k, v] of Object.entries(mod)) {
    if (typeof v !== "number") continue;
    bag[k] = (bag[k] ?? 0) + v * times;
  }
};

export const computeStats = (p: Player, meta: MetaSave): Stats => {
  const s = baseStats();
  for (const [id, rank] of Object.entries(meta.upgrades)) {
    const def = META_BY_ID[id];
    if (def && rank > 0) applyMod(s, def.per, Math.min(rank, def.ranks));
  }
  for (const inst of p.passives) {
    const def = PASSIVE_BY_ID[inst.id];
    if (def) applyMod(s, def.per, inst.level);
  }
  s.cooldown = Math.max(0.25, s.cooldown);
  s.moveSpeed = Math.max(0.4, s.moveSpeed);
  return s;
};

/** Recomputes stats and carries any max-health gain straight into current health. */
export const refreshStats = (w: World): void => {
  const before = w.player.stats.maxHp;
  w.player.stats = computeStats(w.player, w.meta);
  const gain = w.player.stats.maxHp - before;
  if (gain > 0) w.player.hp = Math.min(w.player.stats.maxHp, w.player.hp + gain);
  w.player.hp = Math.min(w.player.hp, w.player.stats.maxHp);
};

/** Weapon and passive ids this save is allowed to be offered. */
export const availablePool = (meta: MetaSave): { weapons: string[]; passives: string[] } => {
  const weapons = new Set(STARTER_WEAPONS);
  const passives = new Set(PASSIVES.filter((p) => p.id !== "greed").map((p) => p.id));
  for (const u of UNLOCKS) {
    if (!meta.unlocks.includes(u.id)) continue;
    if (u.grants.kind === "weapon") weapons.add(u.grants.id);
    else passives.add(u.grants.id);
  }
  return { weapons: [...weapons], passives: [...passives] };
};

export const createWorld = (meta: MetaSave, seed: number, startWeapon: string): World => {
  const rng = makeRng(seed);
  const player: Player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hp: 1,
    level: 1,
    xp: 0,
    xpNext: xpForLevel(1),
    stats: baseStats(),
    weapons: [{ id: startWeapon, level: 1, timer: 0.35, mem: {} }],
    passives: [],
    facing: -Math.PI / 2,
    faceX: 1,
    invuln: 1.2,
    regenAcc: 0,
    hurtFlash: 0,
    walkPhase: 0,
    revivesLeft: 0,
  };

  const w: World = {
    rng,
    seed,
    time: 0,
    frame: 0,
    phase: "playing",
    player,
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    particles: [],
    texts: [],
    banners: [],
    cam: { x: 0, y: 0, shake: 0, shakeT: 0 },
    nextEnemyId: 1,
    kills: 0,
    gold: 0,
    damageDealt: 0,
    pending: 0,
    offers: [],
    rerolls: meta.upgrades.reroll ?? 0,
    banishes: meta.upgrades.banish ?? 0,
    banished: new Set<string>(),
    spawnAcc: 0,
    waveIndex: 0,
    bossTimer: 0,
    bossAlive: false,
    // Starts lit. Ramping up from zero would leave the first half second of a
    // run in the dark, which reads as a broken renderer rather than a flicker.
    flicker: 1,
    hitStop: 0,
    unlockedThisRun: [],
    meta,
    torches: [],
    view: { halfW: 240, halfH: 140 },
  };

  w.player.stats = computeStats(player, meta);
  w.player.hp = w.player.stats.maxHp;
  w.player.revivesLeft = Math.floor(w.player.stats.revives);

  // Scenery is scattered once and never moves, so the floor has landmarks to
  // judge speed against instead of scrolling as a featureless texture.
  for (let i = 0; i < 220; i++) {
    w.torches.push({
      x: randRange(rng, -1800, 1800),
      y: randRange(rng, -1400, 1400),
      seed: Math.floor(randRange(rng, 0, 1000)),
    });
  }
  return w;
};

// --- Loadout changes -------------------------------------------------------

export const MAX_WEAPONS = 6;
export const MAX_PASSIVES = 6;

export const hasWeapon = (w: World, id: string): boolean => {
  if (w.player.weapons.some((x) => x.id === id)) return true;
  // Ember Bolt is "held" once it has become Wildfire: offering the base weapon
  // again would let a second copy be levelled up and evolved a second time.
  const def = WEAPON_BY_ID[id];
  return !!def?.evolvesTo && w.player.weapons.some((x) => x.id === def.evolvesTo);
};

export const hasPassive = (w: World, id: string): boolean =>
  w.player.passives.some((x) => x.id === id);

export const addWeapon = (w: World, id: string): void => {
  const inst = w.player.weapons.find((x) => x.id === id);
  const def = WEAPON_BY_ID[id];
  if (!def) return;
  if (inst) {
    inst.level = Math.min(def.maxLevel, inst.level + 1);
  } else {
    w.player.weapons.push({ id, level: 1, timer: 0.2, mem: {} });
  }
};

export const addPassive = (w: World, id: string): void => {
  const inst = w.player.passives.find((x) => x.id === id);
  const def = PASSIVE_BY_ID[id];
  if (!def) return;
  if (inst) inst.level = Math.min(def.maxLevel, inst.level + 1);
  else w.player.passives.push({ id, level: 1 });
  refreshStats(w);
};

/**
 * Swaps a maxed weapon for its evolution when the paired passive is also maxed.
 * Returns the list of evolutions that just happened, so the caller can announce
 * them and record the unlock.
 */
export const applyEvolutions = (w: World): { from: string; to: string }[] => {
  const done: { from: string; to: string }[] = [];
  for (const inst of w.player.weapons) {
    const def = WEAPON_BY_ID[inst.id];
    if (!def?.evolveWith || !def.evolvesTo) continue;
    if (inst.level < def.maxLevel) continue;
    const passive = w.player.passives.find((p) => p.id === def.evolveWith);
    const pdef = PASSIVE_BY_ID[def.evolveWith];
    if (!passive || !pdef || passive.level < pdef.maxLevel) continue;
    const target = WEAPON_BY_ID[def.evolvesTo];
    if (!target) continue;
    done.push({ from: def.name, to: target.name });
    inst.id = target.id;
    inst.level = 1;
    inst.timer = 0.15;
    inst.mem = {};
  }
  return done;
};

/** Which evolutions the current loadout could still reach, for the HUD hint. */
export const evolutionProgress = (
  w: World,
): { weapon: string; passive: string; result: string; ready: boolean }[] => {
  const out: { weapon: string; passive: string; result: string; ready: boolean }[] = [];
  for (const inst of w.player.weapons) {
    const def = WEAPON_BY_ID[inst.id];
    if (!def?.evolveWith || !def.evolvesTo) continue;
    const pdef = PASSIVE_BY_ID[def.evolveWith];
    const target = WEAPON_BY_ID[def.evolvesTo];
    if (!pdef || !target) continue;
    const passive = w.player.passives.find((p) => p.id === def.evolveWith);
    out.push({
      weapon: def.name,
      passive: pdef.name,
      result: target.name,
      ready: inst.level >= def.maxLevel && (passive?.level ?? 0) >= pdef.maxLevel,
    });
  }
  return out;
};
