import { TAU, dist2, norm } from "../core/math.ts";
import { rand, randRange } from "../core/rng.ts";
import { ENEMIES } from "../content/enemies.ts";
import type { Enemy, World } from "../core/types.ts";
import { killEnemy } from "./combat.ts";
import { burst, floatText, shake, spawnProjectile } from "./factory.ts";
import { queryInto, type Grid } from "./grid.ts";

// Enemy movement, contact damage, and the one place the player loses health.

const PLAYER_RADIUS = 6;
const neighbours: Enemy[] = [];

export const damagePlayer = (w: World, amount: number, sourceX: number, sourceY: number): void => {
  const p = w.player;
  if (p.invuln > 0 || p.hp <= 0) return;
  const taken = Math.max(1, amount - p.stats.armor);
  p.hp -= taken;
  // A generous window after every hit, so a crowd cannot chain-stun the player
  // to death in half a second.
  p.invuln = 1.0;
  p.hurtFlash = 0.45;
  shake(w, Math.min(9, 3 + taken * 0.15));
  floatText(w, p.x, p.y - 16, `-${Math.round(taken)}`, "#c33a3a", 15);
  const d = norm(p.x - sourceX, p.y - sourceY);
  burst(w, p.x, p.y, 10, "#c33a3a", { speed: 110, size: 2 });
  p.vx += d.x * 60;
  p.vy += d.y * 60;

  if (p.hp <= 0) {
    if (p.revivesLeft > 0) {
      p.revivesLeft -= 1;
      p.hp = p.stats.maxHp * 0.5;
      p.invuln = 2.5;
      w.banners.push({
        text: "The lamp relights",
        sub: `${p.revivesLeft} spare${p.revivesLeft === 1 ? "" : "s"} left`,
        life: 2.6,
        color: "#e9c2ff",
      });
      burst(w, p.x, p.y, 60, "#e9c2ff", { speed: 200, size: 3, life: 1.2 });
      shake(w, 12);
    } else {
      p.hp = 0;
      w.phase = "dead";
      shake(w, 14);
    }
  }
};

export const stepEnemies = (w: World, dt: number, grid: Grid): void => {
  const p = w.player;
  const out: Enemy[] = [];

  for (const e of w.enemies) {
    if (e.hp <= 0) continue;

    if (e.flash > 0) e.flash -= dt * 5;
    if (e.spawnFade > 0) e.spawnFade -= dt;
    if (e.slowT > 0) e.slowT -= dt;
    if (e.freezeT > 0) e.freezeT -= dt;
    if (e.burnT > 0) {
      e.burnT -= dt;
      e.hp -= e.burnDps * dt;
      if (rand(w.rng) < 0.25) {
        burst(w, e.x, e.y, 1, "#ffb347", { speed: 24, size: 1.2, life: 0.5 });
      }
      if (e.hp <= 0) {
        // Burn ticks are the one damage source that bypasses hurtEnemy, so the
        // kill is routed back through the shared path here.
        killEnemy(w, e, 0);
        continue;
      }
    }

    const def = ENEMIES[e.kind];
    const slowMul = e.slowT > 0 ? 1 - e.slowAmt : 1;
    const frozen = e.freezeT > 0;
    let speed = e.speed * slowMul * (frozen ? 0 : 1);

    const toP = norm(p.x - e.x, p.y - e.y);
    e.faceX = toP.x >= 0 ? 1 : -1;
    e.bob += dt * 6;

    let mvx = 0;
    let mvy = 0;

    if (!frozen) {
      switch (def.behavior) {
        case "chase": {
          mvx = toP.x * speed;
          mvy = toP.y * speed;
          break;
        }
        case "erratic": {
          const wob = Math.sin(w.time * 4 + e.id) * 0.75;
          mvx = (toP.x + -toP.y * wob) * speed;
          mvy = (toP.y + toP.x * wob) * speed;
          break;
        }
        case "phase": {
          const drift = Math.sin(w.time * 1.7 + e.id * 0.7) * 0.35;
          mvx = (toP.x + -toP.y * drift) * speed;
          mvy = (toP.y + toP.x * drift) * speed;
          break;
        }
        case "charge": {
          e.atkTimer -= dt;
          if (e.atkTimer < 0 && e.atkTimer > -0.5) {
            // Mid-dash: keep the velocity chosen when the dash started.
            mvx = e.vx;
            mvy = e.vy;
          } else if (e.atkTimer <= -0.5) {
            e.atkTimer = randRange(w.rng, 1.8, 3.4);
            mvx = toP.x * speed;
            mvy = toP.y * speed;
          } else if (e.atkTimer <= 0.02 && dist2(e.x, e.y, p.x, p.y) < 210 * 210) {
            e.atkTimer = -0.001;
            e.vx = toP.x * speed * 3.4;
            e.vy = toP.y * speed * 3.4;
            mvx = e.vx;
            mvy = e.vy;
            burst(w, e.x, e.y, 8, "#f2703f", { speed: 60, size: 1.6 });
          } else {
            mvx = toP.x * speed * 0.75;
            mvy = toP.y * speed * 0.75;
          }
          break;
        }
        case "ranged": {
          const d2 = dist2(e.x, e.y, p.x, p.y);
          const want = 165;
          if (d2 > want * want * 1.3) {
            mvx = toP.x * speed;
            mvy = toP.y * speed;
          } else if (d2 < want * want * 0.6) {
            mvx = -toP.x * speed;
            mvy = -toP.y * speed;
          } else {
            mvx = -toP.y * speed * 0.6;
            mvy = toP.x * speed * 0.6;
          }
          e.atkTimer -= dt;
          if (e.atkTimer <= 0 && d2 < 320 * 320) {
            e.atkTimer = randRange(w.rng, 1.9, 3.1);
            spawnProjectile(w, "spit", {
              x: e.x,
              y: e.y,
              vx: toP.x * 150,
              vy: toP.y * 150,
              r: 5,
              dmg: e.touchDmg * 0.8,
              life: 3.2,
              color: "#4fa863",
              hostile: true,
              trail: 1,
            });
          }
          break;
        }
      }
    }

    // Boss adds a ring attack on a slow timer, telegraphed by the burst.
    if (e.boss && !frozen) {
      e.atkTimer -= dt;
      if (e.atkTimer <= 0) {
        e.atkTimer = randRange(w.rng, 3.4, 4.6);
        const base = randRange(w.rng, 0, TAU);
        for (let i = 0; i < 14; i++) {
          const a = base + (i / 14) * TAU;
          spawnProjectile(w, "spit", {
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 125,
            vy: Math.sin(a) * 125,
            r: 6,
            dmg: e.touchDmg * 0.55,
            life: 4,
            // Red, not the violet the player's own wisps use.
            color: "#ff4d5e",
            hostile: true,
            trail: 1,
          });
        }
        burst(w, e.x, e.y, 26, "#c884ee", { speed: 150, size: 2.4 });
      }
    }

    // Crowd separation. Wraiths pass through everything, which is what makes
    // them able to reach the player through a wall of bodies.
    if (def.behavior !== "phase") {
      queryInto(grid, e.x, e.y, e.r * 2 + 6, neighbours);
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (const o of neighbours) {
        if (o === e || o.hp <= 0) continue;
        const rr = e.r + o.r;
        const d2 = dist2(e.x, e.y, o.x, o.y);
        if (d2 > rr * rr || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (rr - d) / rr;
        sx += ((e.x - o.x) / d) * push;
        sy += ((e.y - o.y) / d) * push;
        if (++n >= 8) break;
      }
      if (n > 0) {
        mvx += sx * 130;
        mvy += sy * 130;
      }
    }

    e.knockX *= Math.exp(-9 * dt);
    e.knockY *= Math.exp(-9 * dt);
    e.x += (mvx + e.knockX) * dt;
    e.y += (mvy + e.knockY) * dt;

    if (e.spawnFade <= 0 && p.invuln <= 0) {
      const rr = e.r + PLAYER_RADIUS;
      if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
        damagePlayer(w, e.touchDmg, e.x, e.y);
        // The body that landed the hit is thrown clear, so a dense crowd opens
        // up for a moment instead of grinding the player down where they stand.
        if (!e.boss) {
          const away = norm(e.x - p.x, e.y - p.y);
          e.knockX += away.x * 220 * (1 - def.knockResist);
          e.knockY += away.y * 220 * (1 - def.knockResist);
        }
      }
    }

    out.push(e);
  }
  w.enemies = out;
};

/** Hostile projectiles are checked against the player after the enemies move. */
export const stepHostileProjectiles = (w: World): void => {
  const p = w.player;
  const out = [];
  for (const pr of w.projectiles) {
    if (!pr.hostile) {
      out.push(pr);
      continue;
    }
    const rr = pr.r + PLAYER_RADIUS;
    if (dist2(pr.x, pr.y, p.x, p.y) < rr * rr) {
      damagePlayer(w, pr.dmg, pr.x, pr.y);
      burst(w, pr.x, pr.y, 8, pr.color, { speed: 90, size: 1.8 });
      continue;
    }
    out.push(pr);
  }
  w.projectiles = out;
};
