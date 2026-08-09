import type { StatMod } from "../core/types.ts";

// Everything that survives a death. Shards bought here apply to every future
// descent, which is what turns a lost run into progress rather than a loss.

export type MetaUpgrade = {
  id: string;
  name: string;
  blurb: string;
  color: string;
  /** Reuses an existing card icon so the crypt shop matches the run UI. */
  icon: string;
  ranks: number;
  /** Shard price of the next rank, given how many are already owned. */
  cost: (rank: number) => number;
  per: StatMod;
  fmt: (rank: number) => string;
};

const pct = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}%`;

export const META_UPGRADES: MetaUpgrade[] = [
  {
    id: "might",
    name: "Might",
    blurb: "All damage, permanently.",
    color: "#c33a3a",
    icon: "whetstone",
    ranks: 8,
    cost: (r) => 30 + r * r * 22,
    per: { damage: 0.06 },
    fmt: (r) => pct(0.06 * r) + " damage",
  },
  {
    id: "vigor",
    name: "Vigor",
    blurb: "You can take more before the lamp goes out.",
    color: "#4fa863",
    icon: "talisman",
    ranks: 8,
    cost: (r) => 25 + r * r * 18,
    per: { maxHp: 16 },
    fmt: (r) => `+${16 * r} max health`,
  },
  {
    id: "alacrity",
    name: "Alacrity",
    blurb: "Every weapon comes off cooldown sooner.",
    color: "#74d8f2",
    icon: "coldiron",
    ranks: 6,
    cost: (r) => 45 + r * r * 34,
    per: { cooldown: -0.035 },
    fmt: (r) => pct(-0.035 * r) + " cooldown",
  },
  {
    id: "haste",
    name: "Haste",
    blurb: "Move faster. In this game that is defence.",
    color: "#c884ee",
    icon: "bellclap",
    ranks: 6,
    cost: (r) => 35 + r * r * 24,
    per: { moveSpeed: 0.04 },
    fmt: (r) => pct(0.04 * r) + " move speed",
  },
  {
    id: "fortune",
    name: "Fortune",
    blurb: "Levels arrive faster, so builds come online sooner.",
    color: "#9ee86b",
    icon: "censer",
    ranks: 6,
    cost: (r) => 40 + r * r * 30,
    per: { xpGain: 0.09 },
    fmt: (r) => pct(0.09 * r) + " experience",
  },
  {
    id: "magnetism",
    name: "Magnetism",
    blurb: "Souls come to you instead of the other way round.",
    color: "#3a86c8",
    icon: "loadstone",
    ranks: 5,
    cost: (r) => 25 + r * r * 16,
    per: { magnet: 16 },
    fmt: (r) => `+${16 * r} pickup range`,
  },
  {
    id: "plate",
    name: "Grave Plate",
    blurb: "Flat reduction on every hit you take.",
    color: "#aab2c6",
    icon: "ossuary",
    ranks: 5,
    cost: (r) => 50 + r * r * 40,
    per: { armor: 1 },
    fmt: (r) => `+${r} armour`,
  },
  {
    id: "mend",
    name: "Slow Mend",
    blurb: "The wound closes while you keep walking.",
    color: "#f6f1e2",
    icon: "heal",
    ranks: 5,
    cost: (r) => 45 + r * r * 32,
    per: { regen: 0.35 },
    fmt: (r) => `+${(0.35 * r).toFixed(2)} health per second`,
  },
  {
    id: "avarice",
    name: "Avarice",
    blurb: "Shards from every descent, compounding into the next.",
    color: "#ffb347",
    icon: "greed",
    ranks: 5,
    cost: (r) => 60 + r * r * 44,
    per: { goldGain: 0.18 },
    fmt: (r) => pct(0.18 * r) + " shards",
  },
  {
    id: "fate",
    name: "Fate",
    blurb: "Better cards on offer when you level.",
    color: "#ffe27a",
    icon: "conductor",
    ranks: 4,
    cost: (r) => 70 + r * r * 60,
    per: { luck: 0.12 },
    fmt: (r) => pct(0.12 * r) + " luck",
  },
  {
    id: "secondlamp",
    name: "Second Lamp",
    blurb: "Die once per descent and get back up at half health.",
    color: "#e9c2ff",
    icon: "wisp",
    ranks: 2,
    cost: (r) => 260 + r * 420,
    per: { revives: 1 },
    fmt: (r) => `${r} extra life${r === 1 ? "" : "s"} per descent`,
  },
];

export const META_BY_ID: Record<string, MetaUpgrade> = Object.fromEntries(
  META_UPGRADES.map((u) => [u.id, u]),
);

/** Rerolls and banishes are bought separately, because they are per level-up. */
export const CHOICE_UPGRADES: MetaUpgrade[] = [
  {
    id: "reroll",
    name: "Rerolls",
    blurb: "Redraw the cards on a level-up.",
    color: "#74d8f2",
    icon: "hourglass",
    ranks: 4,
    cost: (r) => 55 + r * r * 45,
    per: {},
    fmt: (r) => `${r} reroll${r === 1 ? "" : "s"} per descent`,
  },
  {
    id: "banish",
    name: "Banishes",
    blurb: "Remove a card from the pool for the rest of the descent.",
    color: "#c884ee",
    icon: "zero",
    ranks: 4,
    cost: (r) => 65 + r * r * 50,
    per: {},
    fmt: (r) => `${r} banish${r === 1 ? "" : "es"} per descent`,
  },
];

export const ALL_SHOP = [...META_UPGRADES, ...CHOICE_UPGRADES];
export const SHOP_BY_ID: Record<string, MetaUpgrade> = Object.fromEntries(
  ALL_SHOP.map((u) => [u.id, u]),
);

// ---------------------------------------------------------------------------
// Unlocks
// ---------------------------------------------------------------------------

export type UnlockDef = {
  id: string;
  /** What this unlock adds to the card pool. */
  grants: { kind: "weapon" | "passive"; id: string; name: string };
  label: string;
  hint: string;
};

export const UNLOCKS: UnlockDef[] = [
  {
    id: "survive3",
    grants: { kind: "weapon", id: "nova", name: "Frost Nova" },
    label: "Survive three minutes in one descent",
    hint: "Reach 3:00",
  },
  {
    id: "kills300",
    grants: { kind: "weapon", id: "shrapnel", name: "Bone Shrapnel" },
    label: "Put 300 things back in the ground, across all descents",
    hint: "300 total kills",
  },
  {
    id: "level12",
    grants: { kind: "weapon", id: "sigil", name: "Lightning Sigil" },
    label: "Reach level 12 in one descent",
    hint: "Level 12",
  },
  {
    id: "boss1",
    grants: { kind: "weapon", id: "bloom", name: "Toxic Bloom" },
    label: "Kill the Warden of Ash",
    hint: "Survive the 3:20 boss",
  },
  {
    id: "evolve1",
    grants: { kind: "weapon", id: "wisp", name: "Hollow Wisp" },
    label: "Evolve any weapon",
    hint: "Max a weapon and its paired passive",
  },
  {
    id: "gold400",
    grants: { kind: "passive", id: "greed", name: "Gilded Greed" },
    label: "Carry 400 shards out of a single descent",
    hint: "400 shards in one run",
  },
];

