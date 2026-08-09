import type { Rng } from "./rng.ts";

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/**
 * Every number a build can move. Multipliers start at 1, flat bonuses at 0.
 * `cooldown` is the one where lower is better: 0.6 means weapons fire in 60%
 * of their base interval.
 */
export type Stats = {
  damage: number;
  area: number;
  cooldown: number;
  projSpeed: number;
  duration: number;
  amount: number;
  pierce: number;
  critChance: number;
  critMult: number;
  moveSpeed: number;
  maxHp: number;
  regen: number;
  armor: number;
  magnet: number;
  xpGain: number;
  goldGain: number;
  luck: number;
  revives: number;
};

export const baseStats = (): Stats => ({
  damage: 1,
  area: 1,
  cooldown: 1,
  projSpeed: 1,
  duration: 1,
  amount: 0,
  pierce: 0,
  critChance: 0.05,
  critMult: 2,
  moveSpeed: 1,
  maxHp: 125,
  regen: 0.5,
  armor: 0,
  magnet: 72,
  xpGain: 1,
  goldGain: 1,
  luck: 1,
  revives: 0,
});

/** A partial stat delta. Multiplicative fields are additive percentages here. */
export type StatMod = Partial<Stats>;

// ---------------------------------------------------------------------------
// Weapons and passives
// ---------------------------------------------------------------------------

export type WeaponStats = {
  cooldown: number;
  damage: number;
  area: number;
  speed: number;
  duration: number;
  amount: number;
  pierce: number;
  knockback: number;
};

export type WeaponInst = {
  id: string;
  level: number;
  timer: number;
  /** Free-form per-weapon scratch space (orbit angle, burst counters, ...). */
  mem: Record<string, number>;
};

export type WeaponDef = {
  id: string;
  name: string;
  blurb: string;
  color: string;
  icon: string;
  maxLevel: number;
  /** Resolved weapon stats before player stats are applied. */
  at: (level: number) => WeaponStats;
  /** Per-level upgrade text, index 0 describes going from level 1 to 2. */
  upgrades: string[];
  fire: (w: World, inst: WeaponInst, s: WeaponStats) => void;
  /** Optional per-frame work, for weapons with a companion that must move. */
  tick?: (w: World, inst: WeaponInst, s: WeaponStats, dt: number) => void;
  /** Reaching max level while holding this passive at max transforms the weapon. */
  evolveWith?: string;
  evolvesTo?: string;
  /** Evolved weapons never appear in the level-up pool directly. */
  hidden?: boolean;
  /** Unlock gate: absent means available from the first run. */
  unlock?: { id: string; label: string };
};

export type PassiveDef = {
  id: string;
  name: string;
  blurb: string;
  color: string;
  icon: string;
  maxLevel: number;
  /** Stat delta applied once per level held. */
  per: StatMod;
  fmt: (level: number) => string;
};

export type PassiveInst = { id: string; level: number };

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export type Player = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  level: number;
  xp: number;
  xpNext: number;
  stats: Stats;
  weapons: WeaponInst[];
  passives: PassiveInst[];
  /** Last non-zero movement direction, in radians. Aims the directional weapons. */
  facing: number;
  faceX: number;
  invuln: number;
  regenAcc: number;
  hurtFlash: number;
  walkPhase: number;
  revivesLeft: number;
};

export type EnemyKind =
  | "rat"
  | "bat"
  | "slime"
  | "skeleton"
  | "ghoul"
  | "spitter"
  | "wraith"
  | "brute"
  | "boss";

export type Enemy = {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  touchDmg: number;
  xp: number;
  gold: number;
  elite: boolean;
  boss: boolean;
  flash: number;
  slowT: number;
  slowAmt: number;
  freezeT: number;
  burnT: number;
  burnDps: number;
  knockX: number;
  knockY: number;
  bob: number;
  faceX: number;
  atkTimer: number;
  spawnFade: number;
};

export type ProjKind = "bolt" | "bone" | "orb" | "spark" | "spit";

export type Projectile = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  maxLife: number;
  pierce: number;
  kind: ProjKind;
  color: string;
  rot: number;
  spin: number;
  knockback: number;
  hostile: boolean;
  hit: Set<number>;
  /** Re-hit interval for lingering shapes like orbiting orbs. 0 means hit once. */
  rehit: number;
  rehitAcc: number;
  homing: number;
  chain: number;
  splitOnKill: number;
  burn: number;
  slow: number;
  freeze: number;
  trail: number;
  /** Orbiting projectiles ignore vx/vy and are placed from these each frame. */
  orbit?: { ang: number; rad: number; speed: number; scorch: number };
  scorchAcc: number;
};

export type HazardKind = "pool" | "scorch" | "nova" | "bolt" | "shatter" | "quake";

export type Hazard = {
  x: number;
  y: number;
  r: number;
  targetR: number;
  dmg: number;
  life: number;
  maxLife: number;
  tick: number;
  acc: number;
  kind: HazardKind;
  color: string;
  slow: number;
  freeze: number;
  burn: number;
  knockback: number;
  seed: number;
  /** Present on slashes: only enemies inside the wedge are hit. */
  arc?: { ang: number; half: number };
  /** Remaining jumps for chaining lightning. */
  chain: number;
  /** Shared between one chain's links so a bolt never doubles back. */
  seen?: Set<number>;
  /** Poison pools that seed more pools as they die. */
  spread: number;
};

export type PickupKind = "gem" | "gold" | "heart" | "chest" | "magnet" | "bomb";

export type Pickup = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: PickupKind;
  value: number;
  tier: number;
  life: number;
  pulled: boolean;
  bob: number;
  /** Seconds on the floor. Souls left behind chase harder the longer they wait. */
  age: number;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  drag: number;
  grav: number;
};

export type FloatText = {
  x: number;
  y: number;
  vy: number;
  life: number;
  text: string;
  color: string;
  size: number;
};

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------

export type OfferKind = "weapon" | "passive" | "heal" | "gold";

export type Offer = {
  kind: OfferKind;
  id: string;
  name: string;
  blurb: string;
  color: string;
  icon: string;
  level: number;
  isNew: boolean;
};

export type RunPhase = "playing" | "levelup" | "dead" | "won";

export type Banner = { text: string; sub: string; life: number; color: string };

export type World = {
  rng: Rng;
  seed: number;
  time: number;
  frame: number;
  phase: RunPhase;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  hazards: Hazard[];
  pickups: Pickup[];
  particles: Particle[];
  texts: FloatText[];
  banners: Banner[];
  cam: { x: number; y: number; shake: number; shakeT: number };
  nextEnemyId: number;
  kills: number;
  gold: number;
  damageDealt: number;
  /** Level-ups banked while a choice screen is already open. */
  pending: number;
  offers: Offer[];
  rerolls: number;
  banishes: number;
  banished: Set<string>;
  spawnAcc: number;
  waveIndex: number;
  bossTimer: number;
  bossAlive: boolean;
  /** Ambient light flicker, drives the torch glow. */
  flicker: number;
  hitStop: number;
  unlockedThisRun: string[];
  meta: MetaSave;
  /** Rendering-only: torch positions baked from the floor decor. */
  torches: { x: number; y: number; seed: number }[];
  /** Half the visible world, in world pixels. The renderer keeps this current
   *  so the spawn director can place enemies just outside whatever the window
   *  is showing, on an ultrawide monitor as well as a laptop. */
  view: { halfW: number; halfH: number };
};

// ---------------------------------------------------------------------------
// Persistent save
// ---------------------------------------------------------------------------

export type MetaSave = {
  version: number;
  shards: number;
  upgrades: Record<string, number>;
  unlocks: string[];
  stats: {
    runs: number;
    bestTime: number;
    bestLevel: number;
    kills: number;
    wins: number;
    evolutions: string[];
  };
};
