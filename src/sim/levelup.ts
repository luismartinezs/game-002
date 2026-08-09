import { pickWeighted, rand } from "../core/rng.ts";
import { PASSIVE_BY_ID } from "../content/passives.ts";
import { WEAPON_BY_ID } from "../content/weapons.ts";
import type { Offer, World } from "../core/types.ts";
import {
  MAX_PASSIVES,
  MAX_WEAPONS,
  addPassive,
  addWeapon,
  availablePool,
  hasPassive,
  hasWeapon,
  refreshStats,
} from "./world.ts";

// Card generation. A candidate is anything the player could legally take right
// now; weights then bias the draw towards finishing an evolution, because the
// evolution is the payoff the whole build was aiming at.

type Candidate = { offer: Offer; weight: number };

const weaponUpgradeCandidates = (w: World): Candidate[] => {
  const out: Candidate[] = [];
  for (const inst of w.player.weapons) {
    const def = WEAPON_BY_ID[inst.id];
    if (!def || inst.level >= def.maxLevel) continue;
    const nextLevel = inst.level + 1;

    // If the paired passive is already maxed, this weapon is the last step to
    // an evolution, so it is offered far more often.
    let weight = 11;
    if (def.evolveWith) {
      const p = w.player.passives.find((x) => x.id === def.evolveWith);
      const pdef = PASSIVE_BY_ID[def.evolveWith];
      if (p && pdef && p.level >= pdef.maxLevel && nextLevel >= def.maxLevel) weight = 46;
    }

    out.push({
      weight,
      offer: {
        kind: "weapon",
        id: def.id,
        name: def.name,
        blurb: def.upgrades[inst.level - 1] ?? "Sharper in every way",
        color: def.color,
        icon: def.icon,
        level: nextLevel,
        isNew: false,
      },
    });
  }
  return out;
};

const passiveUpgradeCandidates = (w: World): Candidate[] => {
  const out: Candidate[] = [];
  for (const inst of w.player.passives) {
    const def = PASSIVE_BY_ID[inst.id];
    if (!def || inst.level >= def.maxLevel) continue;
    const nextLevel = inst.level + 1;

    let weight = 10;
    const paired = w.player.weapons.find((x) => WEAPON_BY_ID[x.id]?.evolveWith === def.id);
    if (paired) {
      const wdef = WEAPON_BY_ID[paired.id]!;
      if (paired.level >= wdef.maxLevel && nextLevel >= def.maxLevel) weight = 46;
      else weight = 16;
    }

    out.push({
      weight,
      offer: {
        kind: "passive",
        id: def.id,
        name: def.name,
        blurb: def.fmt(nextLevel),
        color: def.color,
        icon: def.icon,
        level: nextLevel,
        isNew: false,
      },
    });
  }
  return out;
};

const newCandidates = (w: World): Candidate[] => {
  const pool = availablePool(w.meta);
  const out: Candidate[] = [];
  const luck = w.player.stats.luck;

  if (w.player.weapons.length < MAX_WEAPONS) {
    for (const id of pool.weapons) {
      if (hasWeapon(w, id)) continue;
      const def = WEAPON_BY_ID[id];
      if (!def || def.hidden) continue;
      out.push({
        weight: 13 * luck,
        offer: {
          kind: "weapon",
          id,
          name: def.name,
          blurb: def.blurb,
          color: def.color,
          icon: def.icon,
          level: 1,
          isNew: true,
        },
      });
    }
  }
  if (w.player.passives.length < MAX_PASSIVES) {
    for (const id of pool.passives) {
      if (hasPassive(w, id)) continue;
      const def = PASSIVE_BY_ID[id];
      if (!def) continue;
      out.push({
        weight: 11 * luck,
        offer: {
          kind: "passive",
          id,
          name: def.name,
          blurb: def.blurb,
          color: def.color,
          icon: def.icon,
          level: 1,
          isNew: true,
        },
      });
    }
  }
  return out;
};

const consolationOffers = (w: World): Offer[] => [
  {
    kind: "heal",
    id: "heal",
    name: "Bandage",
    blurb: "Restore 40 health right now",
    color: "#4fa863",
    icon: "heal",
    level: 0,
    isNew: false,
  },
  {
    kind: "gold",
    id: "gold",
    name: "Loose Shards",
    blurb: `Take ${25 + w.player.level * 4} shards`,
    color: "#ffb347",
    icon: "gold",
    level: 0,
    isNew: false,
  },
];

export const rollOffers = (w: World, count = 4): Offer[] => {
  const all = [
    ...weaponUpgradeCandidates(w),
    ...passiveUpgradeCandidates(w),
    ...newCandidates(w),
  ].filter((c) => !w.banished.has(`${c.offer.kind}:${c.offer.id}`));

  const chosen = pickWeighted(w.rng, all, count, (c) => c.weight).map((c) => c.offer);

  // When the build is nearly complete there may be nothing left to offer, so
  // the level-up still pays out rather than presenting an empty screen.
  const fillers = consolationOffers(w);
  let i = 0;
  while (chosen.length < count && i < fillers.length * 2) {
    chosen.push(fillers[i % fillers.length]!);
    i++;
  }
  return chosen;
};

export const applyOffer = (w: World, offer: Offer): void => {
  switch (offer.kind) {
    case "weapon":
      addWeapon(w, offer.id);
      break;
    case "passive":
      addPassive(w, offer.id);
      break;
    case "heal":
      w.player.hp = Math.min(w.player.stats.maxHp, w.player.hp + 40);
      break;
    case "gold":
      w.gold += Math.round((25 + w.player.level * 4) * w.player.stats.goldGain);
      break;
    default:
      break;
  }
  refreshStats(w);
};

/** Level-up cards can be thrown away for the rest of the descent. */
export const banishOffer = (w: World, offer: Offer): boolean => {
  if (w.banishes <= 0) return false;
  if (offer.kind === "heal" || offer.kind === "gold") return false;
  w.banishes -= 1;
  w.banished.add(`${offer.kind}:${offer.id}`);
  return true;
};

export const rerollOffers = (w: World): boolean => {
  if (w.rerolls <= 0) return false;
  w.rerolls -= 1;
  w.offers = rollOffers(w, w.offers.length || 4);
  return true;
};

/** Number of cards shown, which grows a little with luck. */
export const offerCount = (w: World): number => (rand(w.rng) < (w.player.stats.luck - 1) * 0.6 ? 5 : 4);
