import { makeRng, rand, randInt, randRange } from "../core/rng.ts";
import { ALL_SPRITES, PALETTE, type SpriteSource, validateSprites } from "./spriteData.ts";

// Turns the character-grid art into canvases once at start-up, because
// drawImage of a prepared canvas is far cheaper per frame than filling
// hundreds of one-pixel rectangles.

export type Baked = { canvas: HTMLCanvasElement; w: number; h: number };

const makeCanvas = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

const ctxOf = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const ctx = c.getContext("2d", { willReadFrequently: false });
  if (!ctx) throw new Error("2d context unavailable");
  ctx.imageSmoothingEnabled = false;
  return ctx;
};

const bakeSource = (rows: SpriteSource, override?: string): Baked => {
  const w = rows[0]!.length;
  const h = rows.length;
  const canvas = makeCanvas(w, h);
  const ctx = ctxOf(canvas);
  for (let y = 0; y < h; y++) {
    const row = rows[y]!;
    for (let x = 0; x < w; x++) {
      const ch = row[x]!;
      if (ch === ".") continue;
      ctx.fillStyle = override ?? PALETTE[ch]!;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return { canvas, w, h };
};

const baked = new Map<string, Baked>();
const bakedWhite = new Map<string, Baked>();
const bakedTint = new Map<string, Baked>();

export const initSprites = (): void => {
  const problems = validateSprites();
  if (problems.length > 0) console.warn("sprite problems:", problems);
  for (const [name, rows] of Object.entries(ALL_SPRITES)) {
    baked.set(name, bakeSource(rows));
    bakedWhite.set(name, bakeSource(rows, "#ffffff"));
  }
};

export const sprite = (name: string): Baked => {
  const b = baked.get(name);
  if (!b) throw new Error(`unknown sprite "${name}"`);
  return b;
};

/** A flat-coloured silhouette, cached per (sprite, colour) pair. */
const tinted = (name: string, color: string): Baked => {
  const key = `${name}|${color}`;
  const hit = bakedTint.get(key);
  if (hit) return hit;
  const rows = ALL_SPRITES[name];
  if (!rows) throw new Error(`unknown sprite "${name}"`);
  const made = bakeSource(rows, color);
  bakedTint.set(key, made);
  return made;
};

export type DrawOpts = {
  flipX?: boolean;
  alpha?: number;
  /** 0 draws the art, 1 draws a pure white silhouette. */
  flash?: number;
  /** Replaces every colour with this one, for frozen or spectral enemies. */
  tint?: string;
  tintAmount?: number;
  scale?: number;
  rot?: number;
};

/**
 * Draws a sprite centred on (x, y) in screen pixels. `scale` is the integer
 * zoom; the caller keeps it whole so the pixels stay square.
 */
export const drawSprite = (
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  opts: DrawOpts = {},
): void => {
  const b = sprite(name);
  const s = opts.scale ?? 1;
  const w = b.w * s;
  const h = b.h * s;
  const flip = opts.flipX === true;
  const rot = opts.rot ?? 0;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01) return;

  const needsTransform = flip || rot !== 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (needsTransform) {
    ctx.translate(x, y);
    if (rot !== 0) ctx.rotate(rot);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(b.canvas, -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(b.canvas, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  }

  const tintAmt = opts.tint ? (opts.tintAmount ?? 0.5) : 0;
  if (tintAmt > 0 && opts.tint) {
    ctx.globalAlpha = alpha * tintAmt;
    const t = tinted(name, opts.tint);
    if (needsTransform) ctx.drawImage(t.canvas, -w / 2, -h / 2, w, h);
    else ctx.drawImage(t.canvas, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  }

  const flash = opts.flash ?? 0;
  if (flash > 0) {
    const wht = bakedWhite.get(name)!;
    ctx.globalAlpha = alpha * Math.min(1, flash);
    if (needsTransform) ctx.drawImage(wht.canvas, -w / 2, -h / 2, w, h);
    else ctx.drawImage(wht.canvas, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  }
  ctx.restore();
};

// ---------------------------------------------------------------------------
// Procedural dungeon floor
// ---------------------------------------------------------------------------

/**
 * Builds one seamlessly repeating flagstone tile. Drawing the ground from a
 * repeating pattern costs one fillRect per frame instead of one per stone.
 */
export const makeFloorTile = (seed: number, size = 96): HTMLCanvasElement => {
  const c = makeCanvas(size, size);
  const ctx = ctxOf(c);
  const rng = makeRng(seed);

  ctx.fillStyle = "#38314f";
  ctx.fillRect(0, 0, size, size);

  const block = 16;
  for (let by = 0; by < size; by += block) {
    // Every other course is offset by half a stone, the way real masonry sits.
    const offset = (by / block) % 2 === 0 ? 0 : block / 2;
    for (let bx = -block; bx < size; bx += block) {
      const x = bx + offset;
      const shade = randInt(rng, 0, 3);
      const base = ["#4b4368", "#554c76", "#443c5f", "#5d5480"][shade]!;
      ctx.fillStyle = base;
      // One pixel of mortar, not two: a wider gap turns the floor into an
      // obvious grid that pulls the eye away from the action.
      ctx.fillRect(x, by, block - 1, block - 1);
      // A lighter top edge and darker bottom edge give each stone depth.
      ctx.fillStyle = "rgba(190,180,225,0.18)";
      ctx.fillRect(x, by, block - 1, 1);
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(x, by + block - 2, block - 1, 1);
      // Speckle, so large floors do not read as flat colour.
      const specks = randInt(rng, 2, 6);
      for (let i = 0; i < specks; i++) {
        ctx.fillStyle = rand(rng) < 0.5 ? "rgba(0,0,0,0.25)" : "rgba(160,150,190,0.10)";
        ctx.fillRect(
          x + randInt(rng, 2, block - 3),
          by + randInt(rng, 2, block - 3),
          1,
          rand(rng) < 0.3 ? 2 : 1,
        );
      }
      if (rand(rng) < 0.18) {
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        const sx = x + randRange(rng, 3, block - 4);
        const sy = by + randRange(rng, 3, block - 4);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + randRange(rng, -5, 5), sy + randRange(rng, -5, 5));
        ctx.stroke();
      }
    }
  }
  return c;
};
