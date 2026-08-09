import { TAU, angleDelta, dist2, norm } from "../core/math.ts";
import { rand, randRange } from "../core/rng.ts";
import { ENEMIES, dmgScale, hpScale } from "../content/enemies.ts";
import type { Enemy, Hazard, Projectile, World } from "../core/types.ts";
import {
  burst,
  floatText,
  nearestEnemy,
  shake,
  spawnHazard,
  spawnPickup,
  spawnProjectile,
} from "./factory.ts";
import { buildGrid, queryInto, type Grid } from "./grid.ts";

// Damage resolution and the two collision passes. Every point of damage in the
// game funnels through hurtEnemy, which is why crits, freezing, shattering and
// the kill rewards only have to be written once.

const PROJECTILE_CAP = 900;

/** Reused between queries so the collision passes allocate nothing per frame. */
const scratch: Enemy[] = [];

export type HitOpts = {
  knockX?: number;
  knockY?: number;
  knockback?: number;
  burn?: number;
  slow?: number;
  freeze?: number;
  /** Set when the hit came from a projectile that splits on kill. */
  split?: number;
  color?: string;
  /** Instant hits from lightning and slashes skip the small crit text. */
  quiet?: boolean;
};

export const hurtEnemy = (w: World, e: Enemy, amount: number, o: HitOpts = {}): boolean => {
  if (e.hp <= 0) return false;
  const st = w.player.stats;
  const crit = rand(w.rng) < st.critChance;
  const dmg = amount * (crit ? st.critMult : 1);
  e.hp -= dmg;
  e.flash = Math.max(e.flash, crit ? 0.2 : 0.12);
  w.damageDealt += dmg;

  if (o.knockback && o.knockback > 0) {
    const def = ENEMIES[e.kind];
    const resist = 1 - def.knockResist;
    const dir = norm(o.knockX ?? 0, o.knockY ?? 0);
    e.knockX += dir.x * o.knockback * resist;
    e.knockY += dir.y * o.knockback * resist;
  }
  if (o.burn && o.burn > 0) {
    e.burnT = Math.max(e.burnT, 2.4);
    e.burnDps = Math.max(e.burnDps, o.burn);
  }
  if (o.slow && o.slow > 0) {
    e.slowT = Math.max(e.slowT, o.slow);
    e.slowAmt = 0.5;
  }
  if (o.freeze && o.freeze > 0) e.freezeT = Math.max(e.freezeT, o.freeze);

  if (!o.quiet || crit) {
    floatText(
      w,
      e.x + randRange(w.rng, -4, 4),
      e.y - e.r - 4,
      crit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`,
      crit ? "#ffe27a" : "#f6f1e2",
      crit ? 17 : 12,
    );
  }
  burst(w, e.x, e.y, crit ? 7 : 3, o.color ?? "#f6f1e2", { speed: 70, size: 1.6, life: 0.6 });

  if (e.hp <= 0) {
    killEnemy(w, e, o.split ?? 0);
    return true;
  }
  return false;
};

export const killEnemy = (w: World, e: Enemy, splitOnKill: number): void => {
  e.hp = 0;
  w.kills += 1;
  const def = ENEMIES[e.kind];

  const frozen = e.freezeT > 0;
  burst(w, e.x, e.y, e.boss ? 90 : e.elite ? 32 : 10, frozen ? "#c9f4ff" : "#c33a3a", {
    speed: e.boss ? 260 : 130,
    size: e.boss ? 3.4 : 2.2,
    life: 1.1,
  });

  // Anything killed while frozen bursts, which is the whole reason to take
  // Absolute Zero over any other cold weapon.
  if (frozen) {
    spawnHazard(w, "shatter", {
      x: e.x,
      y: e.y,
      r: 8,
      targetR: 46 + Math.min(70, e.maxHp * 0.08),
      dmg: 25 + e.maxHp * 0.3,
      life: 0.35,
      tick: 99,
      color: "#c9f4ff",
      knockback: 90,
    });
  }

  // Wildfire's embers throw more embers, so one good chain clears a screen.
  if (splitOnKill > 0 && w.projectiles.length < PROJECTILE_CAP) {
    const base = randRange(w.rng, 0, TAU);
    for (let i = 0; i < 3; i++) {
      const a = base + (i / 3) * TAU;
      spawnProjectile(w, "bolt", {
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * 230,
        vy: Math.sin(a) * 230,
        r: 5,
        dmg: 34,
        life: 1.1,
        pierce: 1,
        color: "#ffb347",
        homing: 6,
        knockback: 40,
        splitOnKill: splitOnKill - 1,
        burn: 12,
        trail: 1,
      });
    }
  }

  if (def.split) {
    for (let i = 0; i < def.split.count; i++) {
      const child = spawnEnemyAt(w, def.split.kind, e.x + randRange(w.rng, -8, 8), e.y + randRange(w.rng, -8, 8));
      child.hp = Math.max(1, child.maxHp * def.split.scale);
      child.maxHp = child.hp;
      child.r *= 0.8;
    }
  }

  const st = w.player.stats;
  const xpValue = Math.max(1, Math.round(e.xp * (e.elite ? 4 : 1)));
  spawnPickup(w, "gem", e.x, e.y, xpValue, xpValue >= 12 ? 2 : xpValue >= 4 ? 1 : 0);

  const goldRoll = e.gold * (e.elite ? 4 : 1);
  if (goldRoll > 0 && (e.boss || e.elite || rand(w.rng) < 0.16 * st.luck)) {
    spawnPickup(w, "gold", e.x, e.y, Math.max(1, Math.round(goldRoll)));
  }
  if (!e.boss && !e.elite && rand(w.rng) < 0.006 * st.luck) {
    spawnPickup(w, "heart", e.x, e.y, 22);
  }
  if (!e.boss && !e.elite && rand(w.rng) < 0.0035 * st.luck) {
    spawnPickup(w, rand(w.rng) < 0.5 ? "magnet" : "bomb", e.x, e.y, 1);
  }
  if (e.elite || e.boss) {
    spawnPickup(w, "chest", e.x, e.y, e.boss ? 4 : 1);
    shake(w, e.boss ? 12 : 5);
  }
};

/** Creates an enemy from its template with the run's time scaling folded in. */
export const spawnEnemyAt = (w: World, kind: Enemy["kind"], x: number, y: number): Enemy => {
  const def = ENEMIES[kind];
  const hpMul = hpScale(w.time);
  const dmgMul = dmgScale(w.time);
  const e: Enemy = {
    id: w.nextEnemyId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: def.hp * hpMul,
    maxHp: def.hp * hpMul,
    r: def.r,
    speed: def.speed,
    touchDmg: def.touchDmg * dmgMul,
    xp: def.xp,
    gold: def.gold,
    elite: false,
    boss: false,
    flash: 0,
    slowT: 0,
    slowAmt: 0,
    freezeT: 0,
    burnT: 0,
    burnDps: 0,
    knockX: 0,
    knockY: 0,
    bob: randRange(w.rng, 0, TAU),
    faceX: 1,
    atkTimer: randRange(w.rng, 0.5, 2.2),
    spawnFade: 0.35,
  };
  w.enemies.push(e);
  return e;
};

// ---------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------

export const stepProjectiles = (w: World, dt: number, grid: Grid): void => {
  const p = w.player;
  const out: Projectile[] = [];
  for (const pr of w.projectiles) {
    pr.life -= dt;
    if (pr.life <= 0) {
      if (pr.kind === "bolt" || pr.kind === "spark") {
        burst(w, pr.x, pr.y, 4, pr.color, { speed: 50, size: 1.4, life: 0.5 });
      }
      continue;
    }

    if (pr.orbit) {
      // Orbiting shapes are positioned from the player every frame rather than
      // integrated, so they never drift out of the ring when the player runs.
      pr.orbit.ang += pr.orbit.speed * dt;
      pr.x = p.x + Math.cos(pr.orbit.ang) * pr.orbit.rad;
      pr.y = p.y + Math.sin(pr.orbit.ang) * pr.orbit.rad;
      if (pr.orbit.scorch > 0) {
        pr.scorchAcc += dt;
        if (pr.scorchAcc >= pr.orbit.scorch) {
          pr.scorchAcc = 0;
          spawnHazard(w, "scorch", {
            x: pr.x,
            y: pr.y,
            r: 16,
            targetR: 16,
            dmg: pr.dmg * 0.3,
            life: 1.6,
            tick: 0.35,
            color: pr.color,
            burn: pr.dmg * 0.12,
          });
        }
      }
    } else {
      if (pr.homing > 0) {
        const t = nearestEnemy(w, pr.x, pr.y, 260, pr.hit);
        if (t) {
          const want = norm(t.x - pr.x, t.y - pr.y);
          const speed = Math.hypot(pr.vx, pr.vy);
          const cur = norm(pr.vx, pr.vy);
          const nx = cur.x + (want.x - cur.x) * Math.min(1, pr.homing * dt);
          const ny = cur.y + (want.y - cur.y) * Math.min(1, pr.homing * dt);
          const n = norm(nx, ny);
          pr.vx = n.x * speed;
          pr.vy = n.y * speed;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
    }
    pr.rot += pr.spin * dt;

    if (pr.trail > 0 && w.particles.length < 800 && rand(w.rng) < 0.7) {
      w.particles.push({
        x: pr.x,
        y: pr.y,
        vx: randRange(w.rng, -8, 8),
        vy: randRange(w.rng, -8, 8),
        life: 0.28,
        maxLife: 0.28,
        size: 1.2 + pr.trail * 0.7,
        color: pr.color,
        drag: 4,
        grav: 0,
      });
    }

    if (pr.hostile) {
      out.push(pr);
      continue;
    }

    // Lingering shapes re-arm on a timer; single-hit shots use the hit set.
    if (pr.rehit > 0) {
      pr.rehitAcc -= dt;
      if (pr.rehitAcc <= 0) {
        pr.rehitAcc = pr.rehit;
        pr.hit.clear();
      }
    }

    queryInto(grid, pr.x, pr.y, pr.r + 16, scratch);
    let dead = false;
    for (const e of scratch) {
      if (e.hp <= 0 || pr.hit.has(e.id)) continue;
      const rr = pr.r + e.r;
      if (dist2(pr.x, pr.y, e.x, e.y) > rr * rr) continue;
      pr.hit.add(e.id);
      const d = norm(pr.orbit ? e.x - p.x : pr.vx, pr.orbit ? e.y - p.y : pr.vy);
      hurtEnemy(w, e, pr.dmg, {
        knockX: d.x,
        knockY: d.y,
        knockback: pr.knockback,
        burn: pr.burn,
        slow: pr.slow,
        freeze: pr.freeze,
        split: pr.splitOnKill,
        color: pr.color,
        quiet: pr.rehit > 0,
      });
      if (pr.pierce <= 0) {
        dead = true;
        burst(w, pr.x, pr.y, 6, pr.color, { speed: 90, size: 1.8, life: 0.5 });
        break;
      }
      pr.pierce -= 1;
    }
    if (!dead) out.push(pr);
  }
  w.projectiles = out;
};

// ---------------------------------------------------------------------------
// Hazards
// ---------------------------------------------------------------------------

const insideArc = (h: Hazard, ex: number, ey: number): boolean => {
  if (!h.arc) return true;
  const a = Math.atan2(ey - h.y, ex - h.x);
  return Math.abs(angleDelta(h.arc.ang, a)) <= h.arc.half;
};

const applyHazard = (w: World, h: Hazard, grid: Grid, once: boolean): void => {
  queryInto(grid, h.x, h.y, h.r + 20, scratch);
  for (const e of scratch) {
    if (e.hp <= 0) continue;
    if (once && h.seen?.has(e.id)) continue;
    const rr = h.r + e.r;
    if (dist2(h.x, h.y, e.x, e.y) > rr * rr) continue;
    if (!insideArc(h, e.x, e.y)) continue;
    if (once) h.seen?.add(e.id);
    const d = norm(e.x - h.x, e.y - h.y);
    hurtEnemy(w, e, h.dmg, {
      knockX: d.x,
      knockY: d.y,
      knockback: h.knockback,
      slow: h.slow,
      freeze: h.freeze,
      burn: h.burn,
      color: h.color,
      quiet: !once,
    });

    // Storm Crown: the strike jumps to the next enemy it has not visited.
    if (h.chain > 0) {
      const remaining = h.chain - 1;
      const next = nearestEnemy(w, e.x, e.y, 190, h.seen);
      // Cleared first, so this link cannot spawn a second jump on a later enemy.
      h.chain = 0;
      if (next) {
        spawnHazard(w, "bolt", {
          x: next.x,
          y: next.y,
          r: h.r * 0.9,
          targetR: h.r * 0.9,
          dmg: h.dmg * 0.85,
          life: h.maxLife,
          tick: 99,
          color: h.color,
          slow: h.slow,
          knockback: h.knockback,
          chain: remaining,
          seen: h.seen,
        });
      }
    }
  }
};

export const stepHazards = (w: World, dt: number, grid: Grid): void => {
  const out: Hazard[] = [];
  for (const h of w.hazards) {
    const before = h.life;
    h.life -= dt;

    // Expanding rings grow over their lifetime; pools hold their size.
    if (h.targetR > h.r) {
      const t = 1 - Math.max(0, h.life) / h.maxLife;
      h.r = h.r + (h.targetR - h.r) * Math.min(1, t * 3.2);
    }

    if (h.tick >= 90) {
      applyHazard(w, h, grid, true);
    } else {
      h.acc += dt;
      if (h.acc >= h.tick) {
        h.acc -= h.tick;
        applyHazard(w, h, grid, false);
      }
    }

    if (h.life <= 0) {
      // Plaguegarden pools seed a smaller pool as they die, so a garden grows.
      if (h.spread > 0 && before > 0) {
        const a = randRange(w.rng, 0, TAU);
        const d = h.r * 0.9;
        spawnHazard(w, "pool", {
          x: h.x + Math.cos(a) * d,
          y: h.y + Math.sin(a) * d,
          r: h.r * 0.72,
          targetR: h.r * 0.72,
          dmg: h.dmg * 0.8,
          life: h.maxLife * 0.7,
          tick: h.tick,
          color: h.color,
          slow: h.slow,
          spread: h.spread - 1,
        });
      }
      continue;
    }
    out.push(h);
  }
  w.hazards = out;
};

export const rebuildGrid = (w: World): Grid => buildGrid(w.enemies, 40);
