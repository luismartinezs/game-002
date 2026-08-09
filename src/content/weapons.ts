import { TAU, angleTo, norm } from "../core/math.ts";
import { randRange, shuffled } from "../core/rng.ts";
import type { Enemy, Stats, WeaponDef, WeaponStats, World } from "../core/types.ts";
import {
  makeParticleRing,
  nearestEnemy,
  onscreenEnemies,
  spawnHazard,
  spawnProjectile,
} from "../sim/factory.ts";

// Weapons only ever spawn things. Damage resolution lives in sim/combat.ts, so
// a weapon never needs to know how armour, crits or freezing work.

/** Folds the player's stats into a weapon's own numbers, once per shot. */
export const resolve = (base: WeaponStats, st: Stats): WeaponStats => ({
  cooldown: Math.max(0.08, base.cooldown * Math.max(0.25, st.cooldown)),
  damage: base.damage * st.damage,
  area: base.area * st.area,
  speed: base.speed * st.projSpeed,
  duration: base.duration * st.duration,
  amount: base.amount + st.amount,
  pierce: base.pierce + st.pierce,
  knockback: base.knockback,
});

const ws = (o: Partial<WeaponStats>): WeaponStats => ({
  cooldown: 1,
  damage: 10,
  area: 1,
  speed: 200,
  duration: 1.5,
  amount: 1,
  pierce: 0,
  knockback: 40,
  ...o,
});

/** Aims each shot at a different enemy, falling back to a fan when targets run out. */
const fanTargets = (
  w: World,
  count: number,
  range: number,
): { ang: number; target: Enemy | null }[] => {
  const used = new Set<number>();
  const out: { ang: number; target: Enemy | null }[] = [];
  const p = w.player;
  for (let i = 0; i < count; i++) {
    const e = nearestEnemy(w, p.x, p.y, range, used);
    if (e) {
      used.add(e.id);
      out.push({ ang: angleTo(p.x, p.y, e.x, e.y), target: e });
    } else {
      const spread = 0.34;
      out.push({ ang: p.facing + (i - (count - 1) / 2) * spread, target: null });
    }
  }
  return out;
};

// ---------------------------------------------------------------------------

export const WEAPONS: WeaponDef[] = [
  // --- Ember Bolt / Wildfire ------------------------------------------------
  {
    id: "ember",
    name: "Ember Bolt",
    blurb: "Seeking motes of fire. They find whatever is closest.",
    color: "#f2703f",
    icon: "ember",
    maxLevel: 8,
    evolveWith: "tinderbox",
    evolvesTo: "wildfire",
    upgrades: [
      "+1 bolt",
      "+6 damage",
      "+1 bolt",
      "+8 damage, faster",
      "Bolts pierce 1 enemy",
      "+1 bolt",
      "+12 damage, tighter homing",
    ],
    at: (l) =>
      ws({
        cooldown: 1.0 - 0.03 * l,
        damage: 14 + 7 * l,
        speed: 195 + 8 * l,
        duration: 1.7,
        amount: 1 + Math.floor(l / 2),
        pierce: l >= 6 ? 1 : 0,
        knockback: 45,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (const { ang } of fanTargets(w, s.amount, 460)) {
        const v = { x: Math.cos(ang), y: Math.sin(ang) };
        spawnProjectile(w, "bolt", {
          x: p.x + v.x * 8,
          y: p.y + v.y * 8,
          vx: v.x * s.speed,
          vy: v.y * s.speed,
          r: 5 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#f2703f",
          homing: 5.5,
          knockback: s.knockback,
          trail: 1,
        });
      }
    },
  },
  {
    id: "wildfire",
    name: "Wildfire",
    blurb: "Every kill throws three more embers. It does not stop.",
    color: "#ffb347",
    icon: "wildfire",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 0.62,
        damage: 100,
        speed: 250,
        duration: 2.1,
        amount: 5,
        pierce: 2,
        knockback: 60,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (const { ang } of fanTargets(w, s.amount, 520)) {
        const v = { x: Math.cos(ang), y: Math.sin(ang) };
        spawnProjectile(w, "bolt", {
          x: p.x + v.x * 8,
          y: p.y + v.y * 8,
          vx: v.x * s.speed,
          vy: v.y * s.speed,
          r: 7 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#ffb347",
          homing: 7,
          knockback: s.knockback,
          splitOnKill: 3,
          burn: s.damage * 0.35,
          trail: 2,
        });
      }
    },
  },

  // --- Rusted Blade / Choir of Edges ---------------------------------------
  {
    id: "blade",
    name: "Rusted Blade",
    blurb: "A wide swing in the direction you are running.",
    color: "#aab2c6",
    icon: "blade",
    maxLevel: 8,
    evolveWith: "whetstone",
    evolvesTo: "choir",
    upgrades: [
      "+11 damage",
      "Wider arc",
      "A third swing",
      "+14 damage",
      "Longer reach",
      "A third swing",
      "+22 damage, heavy knockback",
    ],
    at: (l) =>
      ws({
        cooldown: 0.9 - 0.04 * l,
        damage: 20 + 11 * l,
        area: 1 + 0.09 * l,
        duration: 0.22,
        amount: 2 + (l >= 4 ? 1 : 0) + (l >= 7 ? 1 : 0),
        knockback: 90 + 14 * l,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      // Half-width of the swing wedge, in radians. Area widens the swing as
      // well as lengthening it, so Tinderbox visibly changes the shape.
      const half = 0.62 + s.area * 0.18;
      for (let i = 0; i < s.amount; i++) {
        const ang = p.facing + (i * TAU) / Math.max(1, s.amount);
        spawnHazard(w, "quake", {
          x: p.x,
          y: p.y,
          r: 46 * s.area,
          targetR: 46 * s.area,
          dmg: s.damage,
          life: s.duration,
          tick: 99,
          color: "#e6ecff",
          knockback: s.knockback,
          arc: { ang, half },
        });
        makeParticleRing(w, p.x, p.y, 30 * s.area, 5, "#e6ecff", 40);
      }
    },
  },
  {
    id: "choir",
    name: "Choir of Edges",
    blurb: "Blades all the way around, and they never stop singing.",
    color: "#f6f1e2",
    icon: "choir",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 0.5,
        damage: 150,
        area: 2.0,
        duration: 0.2,
        amount: 1,
        knockback: 240,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      spawnHazard(w, "quake", {
        x: p.x,
        y: p.y,
        r: 74 * s.area,
        targetR: 74 * s.area,
        dmg: s.damage,
        life: s.duration,
        tick: 99,
        color: "#ffffff",
        knockback: s.knockback,
      });
      makeParticleRing(w, p.x, p.y, 56 * s.area, 22, "#f6f1e2", 130);
    },
  },

  // --- Warding Runes / Sundial ---------------------------------------------
  {
    id: "runes",
    name: "Warding Runes",
    blurb: "Stones that circle you and grind anything they touch.",
    color: "#74d8f2",
    icon: "runes",
    maxLevel: 8,
    evolveWith: "loadstone",
    evolvesTo: "sundial",
    upgrades: [
      "+1 rune",
      "+5 damage",
      "+1 rune",
      "They stay out longer",
      "+1 rune",
      "+9 damage, wider circle",
      "+1 rune",
    ],
    at: (l) =>
      ws({
        cooldown: 3.0 - 0.08 * l,
        damage: 13 + 7 * l,
        area: 1 + 0.07 * l,
        speed: 150,
        duration: 2.5 + 0.18 * l,
        amount: 2 + Math.floor(l / 2),
        pierce: 999,
        knockback: 55,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        spawnProjectile(w, "orb", {
          x: p.x,
          y: p.y,
          r: 5.5 * (0.6 + 0.4 * s.area),
          dmg: s.damage,
          life: s.duration,
          pierce: 999,
          rehit: 0.42,
          color: "#74d8f2",
          knockback: s.knockback,
          spin: 6,
          orbit: {
            ang: (i / s.amount) * TAU,
            rad: 36 + 10 * s.area,
            speed: 2.1 * (s.speed / 150),
            scorch: 0,
          },
        });
      }
    },
  },
  {
    id: "sundial",
    name: "Sundial",
    blurb: "Eight burning stones, and the floor remembers where they went.",
    color: "#ffe27a",
    icon: "sundial",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 4.0,
        damage: 85,
        area: 1.5,
        speed: 210,
        duration: 4.2,
        amount: 8,
        pierce: 999,
        knockback: 80,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        spawnProjectile(w, "orb", {
          x: p.x,
          y: p.y,
          r: 7 * (0.6 + 0.4 * s.area),
          dmg: s.damage,
          life: s.duration,
          pierce: 999,
          rehit: 0.3,
          color: "#ffe27a",
          knockback: s.knockback,
          spin: 8,
          burn: s.damage * 0.2,
          orbit: {
            ang: (i / s.amount) * TAU,
            rad: 44 + 12 * s.area,
            speed: 2.4,
            scorch: 0.22,
          },
        });
      }
    },
  },

  // --- Frost Nova / Absolute Zero ------------------------------------------
  {
    id: "nova",
    name: "Frost Nova",
    blurb: "A ring of cold that slows whatever it washes over.",
    color: "#3a86c8",
    icon: "nova",
    maxLevel: 8,
    evolveWith: "coldiron",
    evolvesTo: "zero",
    unlock: { id: "survive3", label: "Survive 3 minutes in one descent" },
    upgrades: [
      "+7 damage",
      "Wider ring",
      "Stronger slow",
      "+11 damage",
      "Wider ring",
      "Fires noticeably faster",
      "+18 damage, brief freeze",
    ],
    at: (l) =>
      ws({
        cooldown: 2.5 - 0.1 * l,
        damage: 15 + 8.5 * l,
        area: 1 + 0.11 * l,
        duration: 0.55,
        amount: 1,
        knockback: 70,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      spawnHazard(w, "nova", {
        x: p.x,
        y: p.y,
        r: 12,
        targetR: 88 * s.area,
        dmg: s.damage,
        life: s.duration,
        tick: 99,
        color: "#74d8f2",
        slow: 2.2,
        knockback: s.knockback,
      });
      makeParticleRing(w, p.x, p.y, 20, 14, "#74d8f2", 150);
    },
  },
  {
    id: "zero",
    name: "Absolute Zero",
    blurb: "Freezes solid. Anything that dies frozen bursts into shrapnel.",
    color: "#c9f4ff",
    icon: "zero",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 1.5,
        damage: 120,
        area: 1.8,
        duration: 0.6,
        amount: 1,
        knockback: 120,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      spawnHazard(w, "nova", {
        x: p.x,
        y: p.y,
        r: 14,
        targetR: 128 * s.area,
        dmg: s.damage,
        life: s.duration,
        tick: 99,
        color: "#c9f4ff",
        slow: 3,
        freeze: 1.4,
        knockback: s.knockback,
      });
      makeParticleRing(w, p.x, p.y, 24, 26, "#c9f4ff", 220);
    },
  },

  // --- Lightning Sigil / Storm Crown ---------------------------------------
  {
    id: "sigil",
    name: "Lightning Sigil",
    blurb: "Picks something on screen and deletes it from above.",
    color: "#ffe27a",
    icon: "sigil",
    maxLevel: 8,
    evolveWith: "conductor",
    evolvesTo: "storm",
    unlock: { id: "level12", label: "Reach level 12 in one descent" },
    upgrades: [
      "+1 strike",
      "+14 damage",
      "+1 strike",
      "Wider blast",
      "+22 damage",
      "+1 strike",
      "+34 damage, strikes stun",
    ],
    at: (l) =>
      ws({
        cooldown: 2.2 - 0.09 * l,
        damage: 30 + 15 * l,
        area: 1 + 0.08 * l,
        duration: 0.3,
        amount: 1 + Math.floor((l + 1) / 3),
        knockback: 40,
      }),
    fire: (w, _inst, s) => {
      const targets = shuffled(w.rng, onscreenEnemies(w, w.view.halfW, w.view.halfH)).slice(0, s.amount);
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        const t = targets[i];
        const x = t ? t.x : p.x + randRange(w.rng, -180, 180);
        const y = t ? t.y : p.y + randRange(w.rng, -120, 120);
        spawnHazard(w, "bolt", {
          x,
          y,
          r: 30 * s.area,
          targetR: 30 * s.area,
          dmg: s.damage,
          life: s.duration,
          tick: 99,
          color: "#ffe27a",
          slow: 0.5,
          knockback: s.knockback,
        });
      }
    },
  },
  {
    id: "storm",
    name: "Storm Crown",
    blurb: "The strike jumps. Then it jumps again, four more times.",
    color: "#fff6c9",
    icon: "storm",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 1.15,
        damage: 130,
        area: 1.4,
        duration: 0.28,
        amount: 4,
        knockback: 60,
      }),
    fire: (w, _inst, s) => {
      const targets = shuffled(w.rng, onscreenEnemies(w, w.view.halfW, w.view.halfH)).slice(0, s.amount);
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        const t = targets[i];
        const x = t ? t.x : p.x + randRange(w.rng, -200, 200);
        const y = t ? t.y : p.y + randRange(w.rng, -130, 130);
        spawnHazard(w, "bolt", {
          x,
          y,
          r: 34 * s.area,
          targetR: 34 * s.area,
          dmg: s.damage,
          life: s.duration,
          tick: 99,
          color: "#fff6c9",
          slow: 0.8,
          knockback: s.knockback,
          chain: 4,
          seen: new Set<number>(),
        });
      }
    },
  },

  // --- Bone Shrapnel / Marrow Storm ----------------------------------------
  {
    id: "shrapnel",
    name: "Bone Shrapnel",
    blurb: "A shotgun of splinters out of your back. Runs cover your retreat.",
    color: "#cfc6b4",
    icon: "shrapnel",
    maxLevel: 8,
    evolveWith: "ossuary",
    evolvesTo: "marrow",
    unlock: { id: "kills300", label: "Put 300 things back in the ground" },
    upgrades: [
      "+2 splinters",
      "+5 damage",
      "+2 splinters",
      "Splinters pierce",
      "+9 damage",
      "+3 splinters",
      "+14 damage, huge knockback",
    ],
    at: (l) =>
      ws({
        cooldown: 1.4 - 0.05 * l,
        damage: 10 + 6 * l,
        speed: 270 + 10 * l,
        duration: 0.85,
        amount: 3 + Math.floor(l * 0.9),
        pierce: l >= 4 ? 1 : 0,
        knockback: 130 + 20 * l,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      const back = p.facing + Math.PI;
      const spread = 0.95;
      for (let i = 0; i < s.amount; i++) {
        const a = back + randRange(w.rng, -spread / 2, spread / 2);
        const sp = s.speed * randRange(w.rng, 0.82, 1.18);
        spawnProjectile(w, "bone", {
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 4.5 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#cfc6b4",
          knockback: s.knockback,
          spin: randRange(w.rng, -14, 14),
        });
      }
    },
  },
  {
    id: "marrow",
    name: "Marrow Storm",
    blurb: "Splinters in every direction, and they bounce off the walls of the world.",
    color: "#f6f1e2",
    icon: "marrow",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 0.95,
        damage: 80,
        speed: 300,
        duration: 1.6,
        amount: 18,
        pierce: 3,
        knockback: 200,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      const base = randRange(w.rng, 0, TAU);
      for (let i = 0; i < s.amount; i++) {
        const a = base + (i / s.amount) * TAU;
        spawnProjectile(w, "bone", {
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * s.speed,
          vy: Math.sin(a) * s.speed,
          r: 6 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#f6f1e2",
          knockback: s.knockback,
          spin: randRange(w.rng, -18, 18),
          homing: 1.4,
        });
      }
    },
  },

  // --- Toxic Bloom / Plaguegarden ------------------------------------------
  {
    id: "bloom",
    name: "Toxic Bloom",
    blurb: "Leaves a pool of rot where you were standing.",
    color: "#9ee86b",
    icon: "bloom",
    maxLevel: 8,
    evolveWith: "hourglass",
    evolvesTo: "plague",
    unlock: { id: "boss1", label: "Kill the first Warden" },
    upgrades: [
      "Bigger pool",
      "+2 damage per tick",
      "Pools last longer",
      "Bigger pool",
      "+4 damage per tick",
      "Pools slow whatever stands in them",
      "+6 damage per tick, drops two",
    ],
    at: (l) =>
      ws({
        cooldown: 2.8 - 0.1 * l,
        damage: 6 + 3.4 * l,
        area: 1 + 0.1 * l,
        duration: 3.4 + 0.25 * l,
        amount: l >= 7 ? 2 : 1,
        knockback: 0,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        const jitter = i === 0 ? 0 : randRange(w.rng, 24, 44);
        const a = randRange(w.rng, 0, TAU);
        spawnHazard(w, "pool", {
          x: p.x + Math.cos(a) * jitter,
          y: p.y + Math.sin(a) * jitter,
          r: 38 * s.area,
          targetR: 38 * s.area,
          dmg: s.damage,
          life: s.duration,
          tick: 0.42,
          color: "#9ee86b",
          slow: 1.1,
        });
      }
    },
  },
  {
    id: "plague",
    name: "Plaguegarden",
    blurb: "The pools seed more pools. Left alone, the floor turns green.",
    color: "#c8ff8f",
    icon: "plague",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 1.9,
        damage: 46,
        area: 1.7,
        duration: 6.0,
        amount: 2,
        knockback: 0,
      }),
    fire: (w, _inst, s) => {
      const p = w.player;
      for (let i = 0; i < s.amount; i++) {
        const a = randRange(w.rng, 0, TAU);
        const jitter = i === 0 ? 0 : randRange(w.rng, 30, 60);
        spawnHazard(w, "pool", {
          x: p.x + Math.cos(a) * jitter,
          y: p.y + Math.sin(a) * jitter,
          r: 52 * s.area,
          targetR: 52 * s.area,
          dmg: s.damage,
          life: s.duration,
          tick: 0.32,
          color: "#c8ff8f",
          slow: 1.6,
          spread: 2,
        });
      }
    },
  },

  // --- Wisp / Hollow King --------------------------------------------------
  {
    id: "wisp",
    name: "Hollow Wisp",
    blurb: "A small dead thing that follows you and shoots what you do not.",
    color: "#c884ee",
    icon: "wisp",
    maxLevel: 8,
    evolveWith: "bellclap",
    evolvesTo: "king",
    unlock: { id: "evolve1", label: "Evolve any weapon" },
    upgrades: [
      "+5 damage",
      "Shoots faster",
      "A second wisp",
      "+8 damage",
      "Shots pierce",
      "A third wisp",
      "+15 damage, shots seek harder",
    ],
    at: (l) =>
      ws({
        cooldown: 0.85 - 0.03 * l,
        damage: 11 + 6 * l,
        speed: 230,
        duration: 1.5,
        amount: 1 + (l >= 3 ? 1 : 0) + (l >= 6 ? 1 : 0),
        pierce: l >= 5 ? 1 : 0,
        knockback: 30,
      }),
    tick: (_w, inst, _s, dt) => {
      inst.mem.ang = (inst.mem.ang ?? 0) + dt * 1.35;
    },
    fire: (w, inst, s) => {
      const p = w.player;
      const ang = inst.mem.ang ?? 0;
      for (let i = 0; i < s.amount; i++) {
        const a = ang + (i / s.amount) * TAU;
        const wx = p.x + Math.cos(a) * 30;
        const wy = p.y + Math.sin(a) * 30 - 6;
        const target = nearestEnemy(w, wx, wy, 420);
        const dir = target
          ? norm(target.x - wx, target.y - wy)
          : { x: Math.cos(p.facing), y: Math.sin(p.facing) };
        spawnProjectile(w, "spark", {
          x: wx,
          y: wy,
          vx: dir.x * s.speed,
          vy: dir.y * s.speed,
          r: 4 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#c884ee",
          homing: 3.5,
          knockback: s.knockback,
          trail: 1,
        });
      }
    },
  },
  {
    id: "king",
    name: "The Hollow King",
    blurb: "Three of them now, and they are not small any more.",
    color: "#e9c2ff",
    icon: "king",
    maxLevel: 1,
    hidden: true,
    upgrades: [],
    at: () =>
      ws({
        cooldown: 0.42,
        damage: 70,
        speed: 300,
        duration: 2.0,
        amount: 3,
        pierce: 4,
        knockback: 70,
      }),
    tick: (_w, inst, _s, dt) => {
      inst.mem.ang = (inst.mem.ang ?? 0) + dt * 1.9;
    },
    fire: (w, inst, s) => {
      const p = w.player;
      const ang = inst.mem.ang ?? 0;
      for (let i = 0; i < s.amount; i++) {
        const a = ang + (i / s.amount) * TAU;
        const wx = p.x + Math.cos(a) * 38;
        const wy = p.y + Math.sin(a) * 38 - 6;
        const target = nearestEnemy(w, wx, wy, 520);
        const dir = target
          ? norm(target.x - wx, target.y - wy)
          : { x: Math.cos(p.facing), y: Math.sin(p.facing) };
        spawnProjectile(w, "spark", {
          x: wx,
          y: wy,
          vx: dir.x * s.speed,
          vy: dir.y * s.speed,
          r: 7 * s.area,
          dmg: s.damage,
          life: s.duration,
          pierce: s.pierce,
          color: "#e9c2ff",
          homing: 6,
          knockback: s.knockback,
          trail: 2,
        });
      }
    },
  },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(
  WEAPONS.map((x) => [x.id, x]),
);

/** Weapons a fresh save can already roll. */
export const STARTER_WEAPONS = ["ember", "blade", "runes"];

/** Wisps are drawn from their weapon's stored angle, so the renderer needs this. */
export const WISP_IDS = new Set(["wisp", "king"]);

export const wispRadius = (id: string): number => (id === "king" ? 38 : 30);
