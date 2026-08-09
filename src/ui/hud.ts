import { BOSS_SCHEDULE } from "../content/enemies.ts";
import { PASSIVE_BY_ID } from "../content/passives.ts";
import { WEAPON_BY_ID } from "../content/weapons.ts";
import type { Banner, World } from "../core/types.ts";
import { iconUrl } from "../render/icons.ts";

// The heads-up display. Everything here is DOM rather than canvas, so the text
// stays crisp at any window size while the game itself keeps whole pixels.

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing element #${id}`);
  return node as T;
};

let refs: {
  hud: HTMLElement;
  xpFill: HTMLElement;
  level: HTMLElement;
  timer: HTMLElement;
  gold: HTMLElement;
  hpFill: HTMLElement;
  hpLabel: HTMLElement;
  weapons: HTMLElement;
  passives: HTMLElement;
  kills: HTMLElement;
  bossWrap: HTMLElement;
  bossName: HTMLElement;
  bossFill: HTMLElement;
  banners: HTMLElement;
} | null = null;

export const initHud = (): void => {
  refs = {
    hud: el("hud"),
    xpFill: el("xp-fill"),
    level: el("chip-level"),
    timer: el("timer"),
    gold: el("chip-gold"),
    hpFill: el("hp-fill"),
    hpLabel: el("hp-label"),
    weapons: el("slot-weapons"),
    passives: el("slot-passives"),
    kills: el("kills-label"),
    bossWrap: el("boss-wrap"),
    bossName: el("boss-name"),
    bossFill: el("boss-fill"),
    banners: el("banners"),
  };
};

export const setHudVisible = (visible: boolean): void => {
  if (refs) refs.hud.hidden = !visible;
};

export const formatTime = (t: number): string => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

// Slots are rebuilt only when the loadout actually changes, because rewriting
// them every frame would restart the icon fade and thrash layout.
let slotSignature = "";

const renderSlots = (w: World): void => {
  if (!refs) return;
  const sig = [
    ...w.player.weapons.map((x) => `${x.id}${x.level}`),
    "|",
    ...w.player.passives.map((x) => `${x.id}${x.level}`),
  ].join(",");
  if (sig === slotSignature) return;
  slotSignature = sig;

  const slotHtml = (
    level: number,
    maxLevel: number,
    color: string,
    icon: string,
    name: string,
  ): string => {
    const pips = Array.from(
      { length: maxLevel },
      (_, i) => `<span class="pip${i < level ? " on" : ""}"></span>`,
    ).join("");
    return `<div class="slot${level >= maxLevel ? " maxed" : ""}" title="${name} — level ${level}">
      <img src="${iconUrl(icon, color)}" alt="${name}" />
      <div class="pips">${pips}</div>
    </div>`;
  };

  refs.weapons.innerHTML = w.player.weapons
    .map((inst) => {
      const def = WEAPON_BY_ID[inst.id];
      if (!def) return "";
      return slotHtml(inst.level, def.maxLevel, def.color, def.icon, def.name);
    })
    .join("");

  refs.passives.innerHTML = w.player.passives
    .map((inst) => {
      const def = PASSIVE_BY_ID[inst.id];
      if (!def) return "";
      return slotHtml(inst.level, def.maxLevel, def.color, def.icon, def.name);
    })
    .join("");
};

const shownBanners = new Map<Banner, HTMLElement>();

const renderBanners = (w: World): void => {
  if (!refs) return;
  for (const b of w.banners) {
    if (shownBanners.has(b)) continue;
    const node = document.createElement("div");
    node.className = "banner";
    node.style.color = b.color;
    node.innerHTML = `<div class="b-main">${b.text}</div><div class="b-sub">${b.sub}</div>`;
    refs.banners.appendChild(node);
    shownBanners.set(b, node);
  }
  for (const [b, node] of shownBanners) {
    if (w.banners.includes(b)) {
      node.style.opacity = String(Math.min(1, b.life / 0.6));
      continue;
    }
    node.remove();
    shownBanners.delete(b);
  }
};

export const updateHud = (w: World): void => {
  if (!refs) return;
  const p = w.player;

  refs.xpFill.style.width = `${Math.min(100, (p.xp / p.xpNext) * 100)}%`;
  refs.level.textContent = `LV ${p.level}`;
  refs.timer.textContent = formatTime(w.time);
  refs.gold.textContent = String(w.gold);
  refs.kills.textContent = `${w.kills} slain`;

  const hpFrac = Math.max(0, p.hp / p.stats.maxHp);
  refs.hpFill.style.width = `${hpFrac * 100}%`;
  refs.hpLabel.textContent = `${Math.ceil(Math.max(0, p.hp))} / ${Math.round(p.stats.maxHp)}`;

  const boss = w.enemies.find((e) => e.boss && e.hp > 0);
  if (boss) {
    refs.bossWrap.hidden = false;
    refs.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    const entry = BOSS_SCHEDULE[w.waveIndex - 1];
    refs.bossName.textContent = entry?.name ?? "The Warden";
  } else {
    refs.bossWrap.hidden = true;
    refs.bossName.textContent = "";
  }

  renderSlots(w);
  renderBanners(w);
};

/** Clears the cached loadout signature so the next run rebuilds its slots. */
export const resetHud = (): void => {
  slotSignature = "";
  for (const [, node] of shownBanners) node.remove();
  shownBanners.clear();
};
