import type { PassiveDef } from "../core/types.ts";

// Passives stack additively: holding Whetstone at level 4 adds 4 x 12% damage.
// `cooldown` is the exception where the delta is negative, because a smaller
// cooldown multiplier means the weapon fires more often.

const pct = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}%`;

export const PASSIVES: PassiveDef[] = [
  {
    id: "whetstone",
    name: "Whetstone",
    blurb: "Every strike lands harder.",
    color: "#c33a3a",
    icon: "whetstone",
    maxLevel: 5,
    per: { damage: 0.12 },
    fmt: (l) => `${pct(0.12 * l)} damage`,
  },
  {
    id: "tinderbox",
    name: "Tinderbox",
    blurb: "Your effects reach wider.",
    color: "#f2703f",
    icon: "tinderbox",
    maxLevel: 5,
    per: { area: 0.14 },
    fmt: (l) => `${pct(0.14 * l)} area`,
  },
  {
    id: "coldiron",
    name: "Cold Iron",
    blurb: "Weapons come off cooldown faster.",
    color: "#74d8f2",
    icon: "coldiron",
    maxLevel: 5,
    per: { cooldown: -0.08 },
    fmt: (l) => `${pct(-0.08 * l)} cooldown`,
  },
  {
    id: "loadstone",
    name: "Loadstone",
    blurb: "Everything you throw flies faster.",
    color: "#aab2c6",
    icon: "loadstone",
    maxLevel: 5,
    per: { projSpeed: 0.16 },
    fmt: (l) => `${pct(0.16 * l)} projectile speed`,
  },
  {
    id: "conductor",
    name: "Conductor",
    blurb: "One more of everything. Rare and enormous.",
    color: "#ffe27a",
    icon: "conductor",
    maxLevel: 3,
    per: { amount: 1 },
    fmt: (l) => `+${l} projectile${l === 1 ? "" : "s"}`,
  },
  {
    id: "ossuary",
    name: "Ossuary",
    blurb: "The dead sharpen your aim.",
    color: "#cfc6b4",
    icon: "ossuary",
    maxLevel: 5,
    per: { critChance: 0.06, critMult: 0.2 },
    fmt: (l) => `${pct(0.06 * l)} crit, +${(0.2 * l).toFixed(1)}x crit damage`,
  },
  {
    id: "censer",
    name: "Censer",
    blurb: "Souls drift to you, and are worth more.",
    color: "#9ee86b",
    icon: "censer",
    maxLevel: 5,
    per: { xpGain: 0.18, magnet: 16 },
    fmt: (l) => `${pct(0.18 * l)} experience, +${16 * l} pickup range`,
  },
  {
    id: "bellclap",
    name: "Vagrant's Bell",
    blurb: "You move like something is chasing you.",
    color: "#c884ee",
    icon: "bellclap",
    maxLevel: 5,
    per: { moveSpeed: 0.08 },
    fmt: (l) => `${pct(0.08 * l)} move speed`,
  },
  {
    id: "talisman",
    name: "Bone Talisman",
    blurb: "The wound closes on its own.",
    color: "#4fa863",
    icon: "talisman",
    maxLevel: 5,
    per: { maxHp: 22, regen: 0.5 },
    fmt: (l) => `+${22 * l} max health, +${(0.5 * l).toFixed(1)} regen/s`,
  },
  {
    id: "hourglass",
    name: "Cracked Hourglass",
    blurb: "What you leave behind lingers.",
    color: "#3a86c8",
    icon: "hourglass",
    maxLevel: 5,
    per: { duration: 0.18 },
    fmt: (l) => `${pct(0.18 * l)} effect duration`,
  },
  {
    id: "greed",
    name: "Gilded Greed",
    blurb: "The crypt pays better.",
    color: "#ffb347",
    icon: "greed",
    maxLevel: 5,
    per: { goldGain: 0.3, luck: 0.06 },
    fmt: (l) => `${pct(0.3 * l)} shards, ${pct(0.06 * l)} luck`,
    // Unlock handled in meta.ts via UNLOCKS.
  },
];

export const PASSIVE_BY_ID: Record<string, PassiveDef> = Object.fromEntries(
  PASSIVES.map((p) => [p.id, p]),
);
