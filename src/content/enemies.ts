import type { EnemyKind } from "../core/types.ts";

// Enemy templates. Actual health and damage are these numbers multiplied by
// the time-based curves at the bottom of the file, so one place controls how
// hard minute 8 is compared with minute 1.

export type Behavior = "chase" | "erratic" | "charge" | "ranged" | "phase";

export type EnemyDef = {
  kind: EnemyKind;
  sprite: string;
  hp: number;
  speed: number;
  r: number;
  touchDmg: number;
  xp: number;
  gold: number;
  behavior: Behavior;
  /** Seconds into the run before this kind starts appearing. */
  from: number;
  /** Relative spawn weight once it has appeared. */
  weight: number;
  /** Slimes leave two smaller slimes behind. */
  split?: { kind: EnemyKind; count: number; scale: number };
  knockResist: number;
};

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  rat: {
    kind: "rat",
    sprite: "rat",
    hp: 10,
    speed: 54,
    r: 7,
    touchDmg: 4,
    xp: 1,
    gold: 1,
    behavior: "chase",
    from: 0,
    weight: 10,
    knockResist: 0,
  },
  bat: {
    kind: "bat",
    sprite: "bat",
    hp: 8,
    speed: 92,
    r: 7,
    touchDmg: 4,
    xp: 1,
    gold: 1,
    behavior: "erratic",
    from: 30,
    weight: 8,
    knockResist: 0,
  },
  slime: {
    kind: "slime",
    sprite: "slime",
    hp: 30,
    speed: 34,
    r: 8,
    touchDmg: 7,
    xp: 2,
    gold: 1,
    behavior: "chase",
    from: 55,
    weight: 6,
    split: { kind: "rat", count: 2, scale: 0.5 },
    knockResist: 0.2,
  },
  skeleton: {
    kind: "skeleton",
    sprite: "skeleton",
    hp: 36,
    speed: 48,
    r: 8,
    touchDmg: 8,
    xp: 3,
    gold: 1,
    behavior: "chase",
    from: 85,
    weight: 8,
    knockResist: 0.15,
  },
  spitter: {
    kind: "spitter",
    sprite: "spitter",
    hp: 28,
    speed: 40,
    r: 8,
    touchDmg: 6,
    xp: 4,
    gold: 2,
    behavior: "ranged",
    from: 130,
    weight: 4,
    knockResist: 0,
  },
  ghoul: {
    kind: "ghoul",
    sprite: "ghoul",
    hp: 68,
    speed: 42,
    r: 9,
    touchDmg: 11,
    xp: 5,
    gold: 2,
    behavior: "charge",
    from: 160,
    weight: 6,
    knockResist: 0.35,
  },
  wraith: {
    kind: "wraith",
    sprite: "wraith",
    hp: 52,
    speed: 78,
    r: 8,
    touchDmg: 9,
    xp: 6,
    gold: 2,
    behavior: "phase",
    from: 220,
    weight: 5,
    knockResist: 0.8,
  },
  brute: {
    kind: "brute",
    sprite: "brute",
    hp: 260,
    speed: 30,
    r: 13,
    touchDmg: 17,
    xp: 22,
    gold: 6,
    behavior: "charge",
    from: 280,
    weight: 2,
    knockResist: 0.7,
  },
  boss: {
    kind: "boss",
    sprite: "boss",
    hp: 2600,
    speed: 38,
    r: 18,
    touchDmg: 20,
    xp: 260,
    gold: 90,
    behavior: "charge",
    from: 1e9,
    weight: 0,
    knockResist: 0.95,
  },
};

/** The three Wardens, in the order they arrive. Killing the third ends the run. */
export const BOSS_SCHEDULE = [
  { at: 200, name: "The Warden of Ash", hpMul: 1, color: "#f2703f" },
  { at: 400, name: "The Warden of Salt", hpMul: 2.6, color: "#74d8f2" },
  { at: 600, name: "The Warden of the Lamp", hpMul: 6.2, color: "#c884ee" },
];

export const RUN_LENGTH = 600;

/**
 * Health curve. At the ten minute mark an ordinary enemy has roughly four times
 * the health it had at the door. Together with the spawn rate below this sets
 * the pressure the player's damage has to keep up with: pressure is roughly
 * spawn rate multiplied by health, which runs from about 8 at the door to about
 * 350 at the end. A single maxed weapon covers most of that, so a build with
 * two working weapons is comfortably ahead.
 */
export const hpScale = (t: number): number => 1 + (t / 120) * 0.62;

/** Damage climbs far more slowly than health, so late hits sting without killing. */
export const dmgScale = (t: number): number => 1 + t / 520;

/** Enemies per second. */
export const spawnRate = (t: number): number => {
  // The linear term carries the first four minutes. After that a squared term
  // takes over, because by then a working build kills faster than any linear
  // rate can feed it, and an empty screen is the one thing this game must not
  // be. It starts at four minutes so it never punishes a run that is already
  // struggling in the middle of the descent.
  const late = Math.max(0, t - 240) / 100;
  return 0.8 + t * 0.013 + late * late * 0.6;
};

export const maxAlive = (t: number): number => Math.min(400, 50 + t * 0.55);

/** Chance any given spawn is an elite: tougher, glowing, and drops a chest. */
export const eliteChance = (t: number): number =>
  Math.min(0.012, 0.0015 + t * 0.000012);

export const availableKinds = (t: number): EnemyDef[] =>
  (Object.values(ENEMIES) as EnemyDef[]).filter((e) => e.weight > 0 && t >= e.from);
