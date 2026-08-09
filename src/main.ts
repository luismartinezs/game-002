import "./styles.css";

import { SHOP_BY_ID } from "./content/meta.ts";
import { attachInput, clearFrameInput, isHeld, readMove, readNumberKey, wasPressed } from "./core/input.ts";
import { loadSave, wipeSave, writeSave } from "./core/save.ts";
import type { MetaSave, World } from "./core/types.ts";
import { ZOOM, initRenderer, renderWorld } from "./render/draw.ts";
import { initSprites } from "./render/sprites.ts";
import { applyOffer, banishOffer, rerollOffers } from "./sim/levelup.ts";
import { onLevelChosen, stepWorld } from "./sim/step.ts";
import { createWorld } from "./sim/world.ts";
import { initHud, resetHud, setHudVisible, updateHud } from "./ui/hud.ts";
import {
  clearOverlay,
  renderHub,
  renderLevelUp,
  renderRunEnd,
  type HubHandlers,
} from "./ui/screens.ts";

// Application shell: owns the canvas, the fixed-step loop, the save, and which
// screen is on top. The simulation itself never touches any of this.

type Screen = "hub" | "run" | "levelup" | "ended";

type App = {
  save: MetaSave;
  world: World | null;
  screen: Screen;
  /** Set once when a run ends, so the summary shows the same number twice. */
  earned: number;
};

const canvas = document.getElementById("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false });
if (!ctx) throw new Error("this browser has no 2d canvas");

const app: App = { save: loadSave(), world: null, screen: "hub", earned: 0 };

// --- Canvas sizing ---------------------------------------------------------

let viewW = 960;
let viewH = 540;

const resize = (): void => {
  // The backing store follows the device pixel ratio so HUD text and damage
  // numbers stay sharp, while sprites keep whole-pixel edges via ZOOM.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = Math.max(320, Math.floor(window.innerWidth));
  viewH = Math.max(240, Math.floor(window.innerHeight));
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
};

// --- Screen transitions ----------------------------------------------------

const hubHandlers: HubHandlers = {
  onDescend: (startWeapon) => startRun(startWeapon),
  onBuy: (id) => {
    const def = SHOP_BY_ID[id];
    if (!def) return;
    const rank = app.save.upgrades[id] ?? 0;
    if (rank >= def.ranks) return;
    const cost = def.cost(rank);
    if (app.save.shards < cost) return;
    app.save.shards -= cost;
    app.save.upgrades[id] = rank + 1;
    writeSave(app.save);
    renderHub(app.save, hubHandlers);
  },
  onWipe: () => {
    wipeSave();
    app.save = loadSave();
    renderHub(app.save, hubHandlers);
  },
};

const showHub = (): void => {
  app.screen = "hub";
  app.world = null;
  setHudVisible(false);
  renderHub(app.save, hubHandlers);
};

const startRun = (startWeapon: string): void => {
  const seed = (Math.random() * 0xffffffff) >>> 0;
  app.world = createWorld(app.save, seed, startWeapon);
  app.screen = "run";
  app.earned = 0;
  resetHud();
  setHudVisible(true);
  clearOverlay();
};

const levelUpHandlers = {
  onPick: (index: number) => {
    const w = app.world;
    if (!w || w.phase !== "levelup") return;
    const offer = w.offers[index];
    if (!offer) return;
    applyOffer(w, offer);
    onLevelChosen(w);
    if (w.phase === "levelup") renderLevelUp(w, levelUpHandlers);
    else {
      clearOverlay();
      app.screen = "run";
    }
  },
  onReroll: () => {
    const w = app.world;
    if (!w) return;
    if (rerollOffers(w)) renderLevelUp(w, levelUpHandlers);
  },
  onBanish: (index: number) => {
    const w = app.world;
    if (!w) return;
    const offer = w.offers[index];
    if (!offer) return;
    if (!banishOffer(w, offer)) return;
    // The banished card is replaced immediately rather than leaving a gap.
    if (rerollOffers(w)) renderLevelUp(w, levelUpHandlers);
    else {
      w.offers.splice(index, 1);
      renderLevelUp(w, levelUpHandlers);
    }
  },
};

const endRun = (w: World): void => {
  const won = w.phase === "won";
  const earned = Math.round(w.gold);
  app.earned = earned;

  app.save.shards += earned;
  app.save.stats.runs += 1;
  app.save.stats.kills += w.kills;
  app.save.stats.bestTime = Math.max(app.save.stats.bestTime, w.time);
  app.save.stats.bestLevel = Math.max(app.save.stats.bestLevel, w.player.level);
  if (won) app.save.stats.wins += 1;
  writeSave(app.save);

  app.screen = "ended";
  setHudVisible(false);
  renderRunEnd(w, app.save, earned, won, {
    onAgain: () => startRun(w.player.weapons[0]?.id ?? "ember"),
    onHub: () => showHub(),
  });
};

// --- The loop --------------------------------------------------------------

const FIXED_DT = 1 / 60;
let accumulator = 0;
let last = performance.now();

const handleRunKeys = (w: World): void => {
  if (app.screen !== "levelup") return;
  const n = readNumberKey();
  if (n >= 0 && n < w.offers.length) {
    if (isHeld("ShiftLeft") || isHeld("ShiftRight")) levelUpHandlers.onBanish(n);
    else levelUpHandlers.onPick(n);
  }
  if (wasPressed("KeyR")) levelUpHandlers.onReroll();
};

const frame = (now: number): void => {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;

  const w = app.world;
  if (w) {
    if (w.phase === "playing" && app.screen === "run") {
      accumulator += elapsed;
      // A fixed step keeps weapon cooldowns and spawn rates identical on a
      // 60Hz and a 144Hz display; only the number of steps per frame changes.
      let steps = 0;
      const move = readMove();
      while (accumulator >= FIXED_DT && steps < 5) {
        accumulator -= FIXED_DT;
        steps += 1;
        stepWorld(w, FIXED_DT, move);
        if (w.phase !== "playing") break;
      }
      if (steps >= 5) accumulator = 0;
    }

    if (w.phase === "levelup" && app.screen === "run") {
      app.screen = "levelup";
      renderLevelUp(w, levelUpHandlers);
    }
    if (w.phase === "playing" && app.screen === "levelup") {
      app.screen = "run";
      clearOverlay();
    }
    if ((w.phase === "dead" || w.phase === "won") && app.screen !== "ended") {
      endRun(w);
    }

    handleRunKeys(w);
    renderWorld(ctx, w, viewW, viewH);
    if (app.screen === "run" || app.screen === "levelup") updateHud(w);
  } else {
    ctx.fillStyle = "#0b0910";
    ctx.fillRect(0, 0, viewW, viewH);
  }

  if (app.screen === "ended" && wasPressed("Enter")) {
    startRun(app.world?.player.weapons[0]?.id ?? "ember");
  }

  clearFrameInput();
};

// --- Boot ------------------------------------------------------------------

initSprites();
initRenderer(ctx);
initHud();
attachInput(window);
resize();
window.addEventListener("resize", resize);
showHub();
requestAnimationFrame(frame);

// Exposed for poking at a live run from the console while tuning. `advance`
// runs the simulation without waiting for real time, which is how a late-run
// screen can be inspected without playing ten minutes to reach it.
(window as unknown as Record<string, unknown>).__crypt = {
  app,
  ZOOM,
  startRun,
  pick: (index: number) => levelUpHandlers.onPick(index),
  renderOnce: () => {
    if (app.world) renderWorld(ctx, app.world, viewW, viewH);
  },
  advance: (seconds: number, move = { x: 0, y: 0 }) => {
    const w = app.world;
    if (!w) return "no run";
    const steps = Math.floor(seconds * 60);
    for (let i = 0; i < steps && w.phase === "playing"; i++) stepWorld(w, FIXED_DT, move);
    return { time: w.time, phase: w.phase, enemies: w.enemies.length, level: w.player.level };
  },
};
