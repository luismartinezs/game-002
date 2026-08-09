import { TAU, clamp } from "../core/math.ts";
import { makeRng, rand, randRange } from "../core/rng.ts";
import { ENEMIES } from "../content/enemies.ts";
import { WISP_IDS, wispRadius } from "../content/weapons.ts";
import type { World } from "../core/types.ts";
import { drawSprite, makeFloorTile } from "./sprites.ts";

// The frame is drawn in three passes:
//   1. the lit world     — floor, scenery, bodies, ground decals
//   2. the lightmap      — multiplied over pass 1, which is what makes the
//                          crypt dark everywhere the lamp and torches do not
//                          reach
//   3. the glow pass     — projectiles, sparks and energy, drawn additively on
//                          top so they read as light sources rather than paint
//
// Anything drawn in pass 1 can be swallowed by the dark. Anything in pass 3
// always shines.

export const ZOOM = 4;

let floorPattern: CanvasPattern | null = null;
let lightCanvas: HTMLCanvasElement | null = null;

/** Ambient colour multiplied over the unlit world. Lower means a darker crypt. */
const AMBIENT = "#635b85";

export const initRenderer = (ctx: CanvasRenderingContext2D): void => {
  floorPattern = ctx.createPattern(makeFloorTile(1337), "repeat");
  lightCanvas = document.createElement("canvas");
};

type View = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  camX: number;
  camY: number;
};

const worldToScreenX = (v: View, x: number): number => (x - v.camX) * ZOOM + v.w / 2;
const worldToScreenY = (v: View, y: number): number => (y - v.camY) * ZOOM + v.h / 2;

// --- Pass 1: floor and scenery --------------------------------------------

const drawFloor = (v: View): void => {
  const { ctx } = v;
  if (!floorPattern) return;
  ctx.save();
  ctx.fillStyle = floorPattern;
  // The pattern is anchored to the world, so the floor scrolls under the
  // player instead of sliding with the camera.
  const ox = -v.camX * ZOOM + v.w / 2;
  const oy = -v.camY * ZOOM + v.h / 2;
  ctx.translate(ox, oy);
  ctx.scale(ZOOM, ZOOM);
  const pad = 200;
  ctx.fillRect(
    (-ox - pad) / ZOOM,
    (-oy - pad) / ZOOM,
    (v.w + pad * 2) / ZOOM,
    (v.h + pad * 2) / ZOOM,
  );
  ctx.restore();
};

type Decor = { x: number; y: number; kind: string; lit: boolean };

const decorFor = (seed: number): { kind: string; lit: boolean } => {
  const r = makeRng(seed * 7919 + 13);
  const roll = rand(r);
  if (roll < 0.22) return { kind: "torch", lit: true };
  if (roll < 0.5) return { kind: "bones", lit: false };
  if (roll < 0.74) return { kind: "rubble", lit: false };
  return { kind: "skull", lit: false };
};

const visibleDecor = (w: World, v: View): Decor[] => {
  const out: Decor[] = [];
  const halfW = v.w / (2 * ZOOM) + 40;
  const halfH = v.h / (2 * ZOOM) + 40;
  for (const t of w.torches) {
    // The scenery field is finite, so it is tiled: the player never runs off
    // the end of the decorated area however far they walk.
    const tx = ((((t.x - w.player.x + 1800) % 3600) + 3600) % 3600) - 1800 + w.player.x;
    const ty = ((((t.y - w.player.y + 1400) % 2800) + 2800) % 2800) - 1400 + w.player.y;
    if (Math.abs(tx - v.camX) > halfW || Math.abs(ty - v.camY) > halfH) continue;
    const d = decorFor(t.seed);
    out.push({ x: tx, y: ty, kind: d.kind, lit: d.lit });
  }
  return out;
};

const drawDecor = (v: View, decor: Decor[], time: number): void => {
  for (const d of decor) {
    const sx = worldToScreenX(v, d.x);
    const sy = worldToScreenY(v, d.y);
    if (d.kind === "torch") {
      drawSprite(v.ctx, "torch", sx, sy, { scale: ZOOM });
    } else {
      drawSprite(v.ctx, d.kind, sx, sy, { scale: ZOOM, alpha: 0.85 });
    }
  }
  void time;
};

// --- Pass 1: ground decals -------------------------------------------------

const drawGroundHazards = (w: World, v: View): void => {
  const { ctx } = v;
  for (const h of w.hazards) {
    if (h.kind !== "pool" && h.kind !== "scorch") continue;
    const sx = worldToScreenX(v, h.x);
    const sy = worldToScreenY(v, h.y);
    const r = h.r * ZOOM;
    const fade = clamp(h.life / Math.max(0.001, h.maxLife), 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.5 * Math.min(1, fade * 2.2);
    const g = ctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    g.addColorStop(0, h.color);
    g.addColorStop(0.7, h.color + "80");
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    // Pools are squashed vertically so they read as lying on the floor.
    ctx.translate(sx, sy);
    ctx.scale(1, 0.62);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
};

// --- Pass 1: bodies --------------------------------------------------------

const drawEnemies = (w: World, v: View): void => {
  // Sorted by depth so the crowd overlaps the way a crowd should.
  const list = w.enemies.filter((e) => e.hp > 0).sort((a, b) => a.y - b.y);
  for (const e of list) {
    const def = ENEMIES[e.kind];
    const sx = worldToScreenX(v, e.x);
    const sy = worldToScreenY(v, e.y) + Math.sin(e.bob) * (e.kind === "bat" ? 3 : 1);
    const scale = e.boss ? ZOOM * 2 : e.elite ? ZOOM + 1 : ZOOM;

    // A soft shadow under every body keeps them from floating on the floor.
    v.ctx.save();
    v.ctx.globalAlpha = 0.32;
    v.ctx.fillStyle = "#000000";
    v.ctx.beginPath();
    v.ctx.ellipse(sx, sy + e.r * ZOOM * 0.9, e.r * ZOOM * 0.85, e.r * ZOOM * 0.34, 0, 0, TAU);
    v.ctx.fill();
    v.ctx.restore();

    const frozen = e.freezeT > 0;
    drawSprite(v.ctx, def.sprite, sx, sy, {
      scale,
      flipX: e.faceX < 0,
      alpha: e.spawnFade > 0 ? clamp(1 - e.spawnFade / 0.35, 0.15, 1) : 1,
      flash: Math.max(0, e.flash),
      tint: frozen ? "#9fe8ff" : e.elite ? "#ffd27a" : e.burnT > 0 ? "#f2703f" : undefined,
      tintAmount: frozen ? 0.75 : e.elite ? 0.35 : 0.3,
    });

    if (e.elite || e.boss) {
      const width = e.boss ? 56 : 30;
      const frac = clamp(e.hp / e.maxHp, 0, 1);
      const bx = sx - width / 2;
      const by = sy - (e.boss ? 44 : 24);
      v.ctx.fillStyle = "rgba(0,0,0,0.7)";
      v.ctx.fillRect(bx - 1, by - 1, width + 2, 5);
      v.ctx.fillStyle = e.boss ? "#c884ee" : "#ffb347";
      v.ctx.fillRect(bx, by, width * frac, 3);
    }
  }
};

const drawPickups = (w: World, v: View): void => {
  for (const pk of w.pickups) {
    const sx = worldToScreenX(v, pk.x);
    const sy = worldToScreenY(v, pk.y) + Math.sin(pk.bob) * 1.5;
    const name =
      pk.kind === "gem"
        ? "gem"
        : pk.kind === "gold"
          ? "coin"
          : pk.kind === "heart"
            ? "heart"
            : pk.kind === "chest"
              ? "chest"
              : pk.kind === "magnet"
                ? "magnet"
                : "bomb";
    const scale = pk.kind === "chest" ? ZOOM : pk.kind === "gem" ? ZOOM * (1 + pk.tier * 0.34) : ZOOM;
    drawSprite(v.ctx, name, sx, sy, { scale: Math.round(scale) });
  }
};

const drawPlayer = (w: World, v: View): void => {
  const p = w.player;
  const sx = worldToScreenX(v, p.x);
  const sy = worldToScreenY(v, p.y);
  const walking = p.walkPhase > 0;
  const frame = walking && Math.floor(p.walkPhase) % 2 === 1 ? "playerWalk" : "player";

  v.ctx.save();
  v.ctx.globalAlpha = 0.36;
  v.ctx.fillStyle = "#000000";
  v.ctx.beginPath();
  v.ctx.ellipse(sx, sy + 9 * ZOOM, 6 * ZOOM, 2.4 * ZOOM, 0, 0, TAU);
  v.ctx.fill();
  v.ctx.restore();

  // The blink during invulnerability is skipped on the first frames after a
  // revive, so the player can still see themselves in a crowd.
  const blink = p.invuln > 0 && Math.floor(p.invuln * 14) % 2 === 0;
  drawSprite(v.ctx, frame, sx, sy, {
    scale: ZOOM,
    flipX: p.faceX < 0,
    alpha: blink ? 0.45 : 1,
    flash: Math.max(0, p.hurtFlash),
  });
};

// --- Pass 2: the lightmap --------------------------------------------------

const addLight = (
  lctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  strength: number,
): void => {
  const g = lctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color.replace(")", `,${strength * 0.55})`).replace("rgb", "rgba"));
  g.addColorStop(1, "rgba(0,0,0,0)");
  lctx.fillStyle = g;
  lctx.beginPath();
  lctx.arc(x, y, radius, 0, TAU);
  lctx.fill();
};

const drawLightmap = (w: World, v: View, decor: Decor[]): void => {
  const lc = lightCanvas;
  if (!lc) return;
  // Half resolution: the lightmap is all soft gradients, so the lost detail is
  // invisible and it costs a quarter of the fill.
  const lw = Math.max(1, Math.floor(v.w / 2));
  const lh = Math.max(1, Math.floor(v.h / 2));
  if (lc.width !== lw || lc.height !== lh) {
    lc.width = lw;
    lc.height = lh;
  }
  const lctx = lc.getContext("2d");
  if (!lctx) return;

  lctx.globalCompositeOperation = "source-over";
  lctx.fillStyle = AMBIENT;
  lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = "lighter";

  const flick = w.flicker;

  // The lamp the player carries. Warm, large, and the reason the crypt is
  // navigable at all.
  const px = worldToScreenX(v, w.player.x) / 2;
  const py = worldToScreenY(v, w.player.y) / 2;
  addLight(lctx, px, py, 215 * flick, "rgb(255,206,142)", 1);

  for (const d of decor) {
    if (!d.kind.startsWith("torch")) continue;
    const tx = worldToScreenX(v, d.x) / 2;
    const ty = (worldToScreenY(v, d.y) - 18) / 2;
    const f = 0.85 + Math.sin(w.time * 9 + d.x * 0.3) * 0.15;
    addLight(lctx, tx, ty, 96 * f, "rgb(255,150,60)", 0.9);
  }

  // Anything glowing also lights the room it is in, which is what sells a
  // screen-clearing build: the whole floor brightens as the projectiles fly.
  for (const pr of w.projectiles) {
    const x = worldToScreenX(v, pr.x) / 2;
    const y = worldToScreenY(v, pr.y) / 2;
    if (x < -60 || y < -60 || x > lw + 60 || y > lh + 60) continue;
    lctx.globalAlpha = 0.5;
    const g = lctx.createRadialGradient(x, y, 0, x, y, 22);
    g.addColorStop(0, pr.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = g;
    lctx.fillRect(x - 22, y - 22, 44, 44);
    lctx.globalAlpha = 1;
  }

  for (const h of w.hazards) {
    const x = worldToScreenX(v, h.x) / 2;
    const y = worldToScreenY(v, h.y) / 2;
    if (x < -160 || y < -160 || x > lw + 160 || y > lh + 160) continue;
    const r = (h.r * ZOOM) / 2 + 14;
    lctx.globalAlpha = 0.55 * clamp(h.life / Math.max(0.001, h.maxLife), 0, 1);
    const g = lctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, h.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    lctx.fillStyle = g;
    lctx.fillRect(x - r, y - r, r * 2, r * 2);
    lctx.globalAlpha = 1;
  }

  v.ctx.save();
  v.ctx.globalCompositeOperation = "multiply";
  v.ctx.imageSmoothingEnabled = true;
  v.ctx.drawImage(lc, 0, 0, v.w, v.h);
  v.ctx.restore();
  v.ctx.imageSmoothingEnabled = false;
};

// --- Pass 3: glow ----------------------------------------------------------

const drawEnergyHazards = (w: World, v: View): void => {
  const { ctx } = v;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const h of w.hazards) {
    if (h.kind === "pool" || h.kind === "scorch") continue;
    const sx = worldToScreenX(v, h.x);
    const sy = worldToScreenY(v, h.y);
    const r = h.r * ZOOM;
    const fade = clamp(h.life / Math.max(0.001, h.maxLife), 0, 1);
    ctx.globalAlpha = fade;

    if (h.arc) {
      // A slash: a bright wedge with a leading edge, swept where the blade went.
      const g = ctx.createRadialGradient(sx, sy, r * 0.25, sx, sy, r);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.75, h.color + "55");
      g.addColorStop(1, h.color);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy, r, h.arc.ang - h.arc.half, h.arc.ang + h.arc.half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r * (1.02 - (1 - fade) * 0.1), h.arc.ang - h.arc.half, h.arc.ang + h.arc.half);
      ctx.stroke();
    } else if (h.kind === "bolt") {
      // A jagged column dropping onto the target, redrawn each frame from the
      // hazard's own seed so it flickers without wandering.
      const rng = makeRng(h.seed + Math.floor(w.time * 30));
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      let x = sx;
      let y = sy - v.h;
      ctx.moveTo(x, y);
      while (y < sy) {
        y += randRange(rng, 14, 30);
        x = sx + randRange(rng, -14, 14) * (1 - (sy - y) / v.h);
        ctx.lineTo(x, Math.min(sy, y));
      }
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, h.color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();
    } else {
      const g = ctx.createRadialGradient(sx, sy, r * 0.55, sx, sy, r);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.8, h.color + "66");
      g.addColorStop(1, h.color);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
};

const drawProjectiles = (w: World, v: View): void => {
  const { ctx } = v;
  ctx.save();
  for (const pr of w.projectiles) {
    ctx.globalCompositeOperation = pr.hostile ? "source-over" : "lighter";
    const sx = worldToScreenX(v, pr.x);
    const sy = worldToScreenY(v, pr.y);
    const r = pr.r * ZOOM;

    if (pr.kind === "bone") {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(pr.rot);
      ctx.fillStyle = pr.color;
      ctx.fillRect(-r * 1.6, -r * 0.4, r * 3.2, r * 0.8);
      ctx.fillRect(-r * 1.9, -r * 0.9, r * 0.7, r * 1.8);
      ctx.fillRect(r * 1.2, -r * 0.9, r * 0.7, r * 1.8);
      ctx.restore();
      continue;
    }

    if (pr.kind === "orb") {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(pr.rot);
      ctx.fillStyle = pr.color;
      ctx.globalAlpha = 0.85;
      // A rune stone: a diamond with a bright core.
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.72, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-r * 0.22, -r * 0.22, r * 0.44, r * 0.44);
      ctx.restore();
      continue;
    }

    if (pr.hostile) {
      // Incoming fire is drawn as a hollow ring with a hard edge, never as the
      // solid white-cored bloom the player's own shots use. In a screen this
      // busy, telling the two apart at a glance is the difference between
      // dodging and walking into it.
      const pulse = 1 + Math.sin(w.time * 12 + pr.x) * 0.12;
      ctx.fillStyle = "#2a0d14";
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.15 * pulse, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.15 * pulse, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "#ffd7d7";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.45 * pulse, 0, TAU);
      ctx.stroke();
      continue;
    }

    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.9);
    g.addColorStop(0, pr.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.5, r * 0.42), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
};

const drawWisps = (w: World, v: View): void => {
  const { ctx } = v;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const inst of w.player.weapons) {
    if (!WISP_IDS.has(inst.id)) continue;
    const count = inst.id === "king" ? 3 : 1 + (inst.level >= 3 ? 1 : 0) + (inst.level >= 6 ? 1 : 0);
    const rad = wispRadius(inst.id);
    const ang = inst.mem.ang ?? 0;
    const color = inst.id === "king" ? "#e9c2ff" : "#c884ee";
    for (let i = 0; i < count; i++) {
      const a = ang + (i / count) * TAU;
      const sx = worldToScreenX(v, w.player.x + Math.cos(a) * rad);
      const sy = worldToScreenY(v, w.player.y + Math.sin(a) * rad - 6) + Math.sin(w.time * 5 + i) * 3;
      const size = inst.id === "king" ? 9 : 6;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, size * 2.6);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.3, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, size * 2.6, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
};

const drawLamp = (w: World, v: View): void => {
  const { ctx } = v;
  const p = w.player;
  const bob = Math.sin(w.time * 3.4) * 2;
  const sx = worldToScreenX(v, p.x) + (p.faceX < 0 ? -16 : 16);
  const sy = worldToScreenY(v, p.y) - 2 + bob;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26 * w.flicker);
  g.addColorStop(0, "#fff3d0");
  g.addColorStop(0.3, "#ffb347");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, 26 * w.flicker, 0, TAU);
  ctx.fill();
  ctx.restore();
};

const drawParticles = (w: World, v: View): void => {
  const { ctx } = v;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const pa of w.particles) {
    const t = pa.life / pa.maxLife;
    ctx.globalAlpha = clamp(t, 0, 1);
    ctx.fillStyle = pa.color;
    const s = pa.size * ZOOM * (0.4 + t * 0.6);
    ctx.fillRect(
      worldToScreenX(v, pa.x) - s / 2,
      worldToScreenY(v, pa.y) - s / 2,
      s,
      s,
    );
  }
  ctx.restore();
};

const drawTexts = (w: World, v: View): void => {
  const { ctx } = v;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const t of w.texts) {
    const a = clamp(t.life / 0.75, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `700 ${t.size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    const sx = worldToScreenX(v, t.x);
    const sy = worldToScreenY(v, t.y);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(10,8,16,0.9)";
    ctx.strokeText(t.text, sx, sy);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, sx, sy);
  }
  ctx.restore();
};

// --- Entry point -----------------------------------------------------------

export const renderWorld = (
  ctx: CanvasRenderingContext2D,
  w: World,
  width: number,
  height: number,
): void => {
  const shakeX = w.cam.shake > 0 ? (Math.random() - 0.5) * w.cam.shake * 2 : 0;
  const shakeY = w.cam.shake > 0 ? (Math.random() - 0.5) * w.cam.shake * 2 : 0;
  const v: View = {
    ctx,
    w: width,
    h: height,
    camX: w.cam.x - shakeX / ZOOM,
    camY: w.cam.y - shakeY / ZOOM,
  };

  w.view.halfW = width / (2 * ZOOM);
  w.view.halfH = height / (2 * ZOOM);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0b0910";
  ctx.fillRect(0, 0, width, height);

  const decor = visibleDecor(w, v);

  drawFloor(v);
  drawDecor(v, decor, w.time);
  drawGroundHazards(w, v);
  drawPickups(w, v);
  drawEnemies(w, v);
  drawPlayer(w, v);

  drawLightmap(w, v, decor);

  drawEnergyHazards(w, v);
  drawProjectiles(w, v);
  drawWisps(w, v);
  drawLamp(w, v);
  drawParticles(w, v);
  drawTexts(w, v);

  // A vignette to pull the eye to the middle of the screen.
  const vg = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.65)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, width, height);
};
