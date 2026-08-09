import { TAU, clamp, damp, dist2, norm, type Vec } from "../core/math.ts";
import { rand, randInt, randRange } from "../core/rng.ts";
import { BOSS_SCHEDULE, RUN_LENGTH } from "../content/enemies.ts";
import { UNLOCKS } from "../content/meta.ts";
import { WEAPON_BY_ID, resolve } from "../content/weapons.ts";
import type { Pickup, World } from "../core/types.ts";
import { damagePlayer, stepEnemies, stepHostileProjectiles } from "./ai.ts";
import { hurtEnemy, rebuildGrid, stepHazards, stepProjectiles } from "./combat.ts";
import { banner, burst, floatText, shake, spawnPickup } from "./factory.ts";
import { offerCount, rollOffers } from "./levelup.ts";
import { recycleStragglers, stepSpawner } from "./spawn.ts";
import { applyEvolutions, xpForLevel } from "./world.ts";

// The frame. Order matters: the player moves, weapons fire from the new
// position, the spawn director tops the crowd up, then everything that can
// collide is resolved against a grid built once for the whole frame.

const BASE_MOVE_SPEED = 84;

const stepPlayer = (w: World, dt: number, move: Vec): void => {
  const p = w.player;
  const speed = BASE_MOVE_SPEED * p.stats.moveSpeed;

  if (move.x !== 0 || move.y !== 0) {
    p.facing = Math.atan2(move.y, move.x);
    if (Math.abs(move.x) > 0.15) p.faceX = move.x > 0 ? 1 : -1;
    p.walkPhase += dt * 9;
  } else {
    p.walkPhase = 0;
  }

  // p.vx/p.vy carry only impulses (recoil from a hit), so they decay away
  // rather than acting as ordinary velocity.
  p.vx *= Math.exp(-8 * dt);
  p.vy *= Math.exp(-8 * dt);
  p.x += (move.x * speed + p.vx) * dt;
  p.y += (move.y * speed + p.vy) * dt;

  if (p.invuln > 0) p.invuln -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt * 2.2;

  if (p.stats.regen > 0 && p.hp < p.stats.maxHp) {
    p.regenAcc += p.stats.regen * dt;
    if (p.regenAcc >= 1) {
      const heal = Math.floor(p.regenAcc);
      p.regenAcc -= heal;
      p.hp = Math.min(p.stats.maxHp, p.hp + heal);
    }
  }
};

const stepWeapons = (w: World, dt: number): void => {
  for (const inst of w.player.weapons) {
    const def = WEAPON_BY_ID[inst.id];
    if (!def) continue;
    const s = resolve(def.at(inst.level), w.player.stats);
    def.tick?.(w, inst, s, dt);
    inst.timer -= dt;
    if (inst.timer <= 0) {
      inst.timer += s.cooldown;
      if (inst.timer < 0) inst.timer = s.cooldown;
      def.fire(w, inst, s);
    }
  }
};

const collectPickup = (w: World, pk: Pickup): void => {
  const p = w.player;
  switch (pk.kind) {
    case "gem": {
      const gained = Math.max(1, Math.round(pk.value * p.stats.xpGain));
      p.xp += gained;
      break;
    }
    case "gold": {
      const gained = Math.max(1, Math.round(pk.value * p.stats.goldGain));
      w.gold += gained;
      floatText(w, p.x, p.y - 22, `+${gained}`, "#ffb347", 13);
      break;
    }
    case "heart": {
      p.hp = Math.min(p.stats.maxHp, p.hp + pk.value);
      floatText(w, p.x, p.y - 22, `+${pk.value}`, "#4fa863", 15);
      burst(w, p.x, p.y, 14, "#4fa863", { speed: 90, size: 2 });
      break;
    }
    case "magnet": {
      for (const other of w.pickups) if (other.kind === "gem") other.pulled = true;
      floatText(w, p.x, p.y - 22, "EVERY SOUL", "#3a86c8", 16);
      break;
    }
    case "bomb": {
      // Clears the screen. Deliberately generous, because the fantasy of the
      // run is being overwhelming rather than careful.
      for (const e of [...w.enemies]) {
        if (dist2(e.x, e.y, p.x, p.y) < 380 * 380) {
          hurtEnemy(w, e, 500 + e.maxHp * 0.5, { quiet: true, color: "#ffe27a" });
        }
      }
      burst(w, p.x, p.y, 90, "#ffe27a", { speed: 320, size: 3.4, life: 1.3 });
      shake(w, 13);
      break;
    }
    case "chest": {
      const rolls = pk.value >= 4 ? 3 : randInt(w.rng, 1, 2);
      w.pending += rolls;
      w.gold += Math.round((18 + w.player.level) * p.stats.goldGain) * pk.value;
      burst(w, p.x, p.y, 50, "#ffe27a", { speed: 180, size: 2.6, life: 1.2 });
      floatText(w, p.x, p.y - 26, `${rolls} LEVELS`, "#ffe27a", 20);
      break;
    }
  }
};

const stepPickups = (w: World, dt: number): void => {
  const p = w.player;
  const magnet = p.stats.magnet;
  const out: Pickup[] = [];
  for (const pk of w.pickups) {
    pk.life -= dt;
    if (pk.life <= 0) continue;
    pk.bob += dt * 5;
    pk.age += dt;

    const d2 = dist2(pk.x, pk.y, p.x, p.y);
    if (!pk.pulled && d2 < magnet * magnet) pk.pulled = true;
    // Souls dropped behind a moving player would otherwise be lost, and losing
    // experience is what stops a build coming online. After a few seconds on
    // the floor a gem starts following, and it eventually outruns the player.
    if (!pk.pulled && pk.kind === "gem" && pk.age > 2.5) pk.pulled = true;

    if (pk.pulled) {
      const d = norm(p.x - pk.x, p.y - pk.y);
      const pull = 260 + Math.max(0, 340 - Math.sqrt(d2)) * 1.8 + Math.min(240, pk.age * 40);
      pk.vx = damp(pk.vx, d.x * pull, 10, dt);
      pk.vy = damp(pk.vy, d.y * pull, 10, dt);
    } else {
      pk.vx *= Math.exp(-4 * dt);
      pk.vy *= Math.exp(-4 * dt);
    }
    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;

    if (d2 < 12 * 12) {
      collectPickup(w, pk);
      continue;
    }
    out.push(pk);
  }
  w.pickups = out;
};

const stepEffects = (w: World, dt: number): void => {
  const parts = w.particles;
  let n = 0;
  for (let i = 0; i < parts.length; i++) {
    const pa = parts[i]!;
    pa.life -= dt;
    if (pa.life <= 0) continue;
    pa.vx *= Math.exp(-pa.drag * dt);
    pa.vy *= Math.exp(-pa.drag * dt);
    pa.vy += pa.grav * dt;
    pa.x += pa.vx * dt;
    pa.y += pa.vy * dt;
    parts[n++] = pa;
  }
  parts.length = n;

  const texts = w.texts;
  let m = 0;
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i]!;
    t.life -= dt;
    if (t.life <= 0) continue;
    t.y += t.vy * dt;
    t.vy *= Math.exp(-3 * dt);
    texts[m++] = t;
  }
  texts.length = m;

  w.banners = w.banners.filter((b) => (b.life -= dt) > 0);
};

const stepCamera = (w: World, dt: number): void => {
  const p = w.player;
  w.cam.x = damp(w.cam.x, p.x, 9, dt);
  w.cam.y = damp(w.cam.y, p.y, 9, dt);
  if (w.cam.shakeT > 0) {
    w.cam.shakeT -= dt;
    w.cam.shake = damp(w.cam.shake, 0, 8, dt);
  } else {
    w.cam.shake = 0;
  }
  w.flicker = damp(w.flicker, randRange(w.rng, 0.85, 1.15), 6, dt);
};

const checkLevelUps = (w: World): void => {
  const p = w.player;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level += 1;
    p.xpNext = xpForLevel(p.level);
    w.pending += 1;
    burst(w, p.x, p.y, 26, "#ffe27a", { speed: 130, size: 2.4, life: 1 });
  }
  if (w.pending > 0 && w.phase === "playing") {
    w.pending -= 1;
    w.offers = rollOffers(w, offerCount(w));
    w.phase = "levelup";
  }
};

/** Awards any unlock whose condition the run has just satisfied. */
export const checkUnlocks = (w: World): void => {
  const met = (id: string): boolean => {
    switch (id) {
      case "survive3":
        return w.time >= 180;
      case "kills300":
        return w.meta.stats.kills + w.kills >= 300;
      case "level12":
        return w.player.level >= 12;
      case "boss1":
        return w.waveIndex >= 1 && !w.bossAlive;
      case "evolve1":
        return w.meta.stats.evolutions.length > 0;
      case "gold400":
        return w.gold >= 400;
      default:
        return false;
    }
  };
  for (const u of UNLOCKS) {
    if (w.meta.unlocks.includes(u.id)) continue;
    if (!met(u.id)) continue;
    w.meta.unlocks.push(u.id);
    w.unlockedThisRun.push(u.id);
    banner(w, `${u.grants.name} unlocked`, u.label, "#ffe27a");
  }
};

const checkBossState = (w: World): void => {
  if (!w.bossAlive) return;
  const stillThere = w.enemies.some((e) => e.boss && e.hp > 0);
  if (stillThere) return;
  w.bossAlive = false;
  const index = w.waveIndex - 1;
  const entry = BOSS_SCHEDULE[index];
  if (entry) banner(w, `${entry.name} falls`, "The way down opens", entry.color);
  if (w.waveIndex >= BOSS_SCHEDULE.length) {
    w.phase = "won";
  }
};

export const stepWorld = (w: World, dtRaw: number, move: Vec): void => {
  if (w.phase !== "playing") return;

  // Hit-stop: a couple of frames of frozen time on a heavy kill, which is most
  // of what makes an impact feel like it landed.
  let dt = dtRaw;
  if (w.hitStop > 0) {
    w.hitStop -= dtRaw;
    dt = dtRaw * 0.12;
  }
  dt = clamp(dt, 0, 1 / 20);

  w.time += dt;
  w.frame += 1;

  stepPlayer(w, dt, move);
  stepWeapons(w, dt);
  stepSpawner(w, dt);
  if (w.frame % 30 === 0) recycleStragglers(w);

  const grid = rebuildGrid(w);
  stepEnemies(w, dt, grid);
  stepProjectiles(w, dt, grid);
  stepHazards(w, dt, grid);
  stepHostileProjectiles(w);
  stepPickups(w, dt);
  stepEffects(w, dt);
  stepCamera(w, dt);

  const evolved = applyEvolutions(w);
  for (const ev of evolved) {
    banner(w, ev.to, `${ev.from} became something else`, "#ffe27a");
    burst(w, w.player.x, w.player.y, 90, "#ffe27a", { speed: 260, size: 3.2, life: 1.4 });
    shake(w, 10);
    if (!w.meta.stats.evolutions.includes(ev.to)) w.meta.stats.evolutions.push(ev.to);
  }

  checkBossState(w);
  checkLevelUps(w);
  checkUnlocks(w);

  if (w.time >= RUN_LENGTH && !w.bossAlive && w.waveIndex >= BOSS_SCHEDULE.length) {
    w.phase = "won";
  }
};

/** Drops a small reward ring when the player closes the level-up screen. */
export const onLevelChosen = (w: World): void => {
  const p = w.player;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    burst(w, p.x + Math.cos(a) * 18, p.y + Math.sin(a) * 18, 3, "#ffe27a", {
      speed: 60,
      size: 2,
    });
  }
  if (rand(w.rng) < 0.08) spawnPickup(w, "heart", p.x + randRange(w.rng, -20, 20), p.y, 20);
  if (w.pending > 0) {
    w.pending -= 1;
    w.offers = rollOffers(w, offerCount(w));
  } else {
    w.phase = "playing";
    w.offers = [];
  }
};

export { damagePlayer };
