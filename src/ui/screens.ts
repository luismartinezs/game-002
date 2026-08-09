import { BOSS_SCHEDULE, RUN_LENGTH } from "../content/enemies.ts";
import { ALL_SHOP, UNLOCKS } from "../content/meta.ts";
import { PASSIVE_BY_ID } from "../content/passives.ts";
import { STARTER_WEAPONS, WEAPON_BY_ID } from "../content/weapons.ts";
import type { MetaSave, Offer, World } from "../core/types.ts";
import { iconUrl } from "../render/icons.ts";
import { availablePool, evolutionProgress } from "../sim/world.ts";
import { formatTime } from "./hud.ts";

// Full-screen panels: the crypt between runs, the level-up draw, and the two
// ways a descent can end. Each render function replaces the overlay wholesale
// and wires its own listeners, so no state survives a screen change.

const overlay = (): HTMLElement => {
  const node = document.getElementById("overlay");
  if (!node) throw new Error("missing #overlay");
  return node;
};

export const clearOverlay = (): void => {
  overlay().innerHTML = "";
};

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// --------------------------------------------------------------- level up --

export type LevelUpHandlers = {
  onPick: (index: number) => void;
  onReroll: () => void;
  onBanish: (index: number) => void;
};

const pipRow = (level: number, max: number): string => {
  if (max <= 1) return "";
  return `<div class="pip-row">${Array.from(
    { length: max },
    (_, i) => `<i class="${i < level ? "on" : ""}"></i>`,
  ).join("")}</div>`;
};

const cardHtml = (o: Offer, index: number, maxLevel: number, evolutionReady: boolean): string => {
  const tag =
    o.kind === "heal" || o.kind === "gold"
      ? "Trinket"
      : o.isNew
        ? "New"
        : evolutionReady
          ? "Completes an evolution"
          : `Level ${o.level}`;
  return `<button class="card${o.isNew ? " is-new" : ""}${evolutionReady ? " is-evo" : ""}"
      data-index="${index}" style="--accent:${o.color}">
    <span class="key">${index + 1}</span>
    <img src="${iconUrl(o.icon, o.color)}" alt="" />
    <div class="c-name">${esc(o.name)}</div>
    <div class="c-tag">${tag}</div>
    <div class="c-blurb">${esc(o.blurb)}</div>
    ${pipRow(o.level, maxLevel)}
  </button>`;
};

export const renderLevelUp = (w: World, h: LevelUpHandlers): void => {
  const evo = evolutionProgress(w);

  const cards = w.offers
    .map((o, i) => {
      const def = o.kind === "weapon" ? WEAPON_BY_ID[o.id] : PASSIVE_BY_ID[o.id];
      const maxLevel = def?.maxLevel ?? 0;
      // A card completes an evolution when taking it would max the last piece.
      let completes = false;
      if (o.kind === "weapon") {
        const wd = WEAPON_BY_ID[o.id];
        if (wd?.evolveWith && o.level >= wd.maxLevel) {
          const p = w.player.passives.find((x) => x.id === wd.evolveWith);
          const pd = PASSIVE_BY_ID[wd.evolveWith];
          completes = !!p && !!pd && p.level >= pd.maxLevel;
        }
      } else if (o.kind === "passive") {
        const paired = w.player.weapons.find((x) => WEAPON_BY_ID[x.id]?.evolveWith === o.id);
        const pd = PASSIVE_BY_ID[o.id];
        if (paired && pd && o.level >= pd.maxLevel) {
          completes = paired.level >= (WEAPON_BY_ID[paired.id]?.maxLevel ?? 99);
        }
      }
      return cardHtml(o, i, maxLevel, completes);
    })
    .join("");

  const pendingNote = w.pending > 0 ? ` · ${w.pending} more waiting` : "";
  const hints = evo
    .filter((e) => !e.ready)
    .slice(0, 2)
    .map((e) => `${e.weapon} + ${e.passive} → ${e.result}`)
    .join(" &nbsp;·&nbsp; ");

  overlay().innerHTML = `
    <div class="scrim">
      <div class="panel">
        <div class="eyebrow">Level ${w.player.level}${pendingNote}</div>
        <h1 class="title">Choose</h1>
        ${hints ? `<div class="lede">Pairs still open: ${hints}</div>` : ""}
        <div class="cards">${cards}</div>
        <div class="row">
          <button class="btn" id="btn-reroll" ${w.rerolls <= 0 ? "disabled" : ""}>
            Reroll (${w.rerolls})
          </button>
          <button class="btn" id="btn-banish" ${w.banishes <= 0 ? "disabled" : ""}>
            Banish (${w.banishes})
          </button>
        </div>
        <div class="hint">
          <span class="kbd">1</span>–<span class="kbd">${w.offers.length}</span> to choose
          · <span class="kbd">R</span> reroll
          · <span class="kbd">shift</span>+number to banish
        </div>
      </div>
    </div>`;

  overlay()
    .querySelectorAll<HTMLButtonElement>(".card")
    .forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        const index = Number(btn.dataset.index);
        if ((ev as MouseEvent).shiftKey) h.onBanish(index);
        else h.onPick(index);
      });
    });
  document.getElementById("btn-reroll")?.addEventListener("click", () => h.onReroll());
  document.getElementById("btn-banish")?.addEventListener("click", () => {
    const note = document.querySelector<HTMLElement>(".hint");
    if (note) note.textContent = "Hold shift and click a card, or press shift and its number.";
  });
};

// -------------------------------------------------------------------- hub --

export type HubHandlers = {
  onDescend: (startWeapon: string) => void;
  onBuy: (id: string) => void;
  onWipe: () => void;
};

let chosenStarter = "ember";

export const renderHub = (save: MetaSave, h: HubHandlers): void => {
  const pool = availablePool(save);
  const starters = [...new Set([...STARTER_WEAPONS, ...pool.weapons])]
    .map((id) => WEAPON_BY_ID[id])
    .filter((d): d is NonNullable<typeof d> => !!d && !d.hidden);
  if (!starters.some((s) => s.id === chosenStarter)) chosenStarter = starters[0]?.id ?? "ember";

  const shopHtml = ALL_SHOP.map((u) => {
    const rank = Math.min(save.upgrades[u.id] ?? 0, u.ranks);
    const maxed = rank >= u.ranks;
    const cost = maxed ? 0 : u.cost(rank);
    const affordable = !maxed && save.shards >= cost;
    const dots = Array.from(
      { length: u.ranks },
      (_, i) => `<i class="${i < rank ? "on" : ""}"></i>`,
    ).join("");
    return `<button class="buy" data-buy="${u.id}" style="--accent:${u.color}"
        ${maxed || !affordable ? "disabled" : ""}>
      <img src="${iconUrl(u.icon, u.color)}" width="34" height="34" alt="" />
      <span>
        <span class="b-name">${esc(u.name)}</span>
        <span class="b-eff">${rank > 0 ? esc(u.fmt(rank)) : esc(u.blurb)}</span>
        <span class="rank-dots">${dots}</span>
      </span>
      <span class="b-cost${maxed ? " maxed" : ""}">${maxed ? "MAX" : `◆ ${cost}`}</span>
    </button>`;
  }).join("");

  const unlockHtml = UNLOCKS.map((u) => {
    const done = save.unlocks.includes(u.id);
    const def =
      u.grants.kind === "weapon" ? WEAPON_BY_ID[u.grants.id] : PASSIVE_BY_ID[u.grants.id];
    return `<div class="unlock${done ? " done" : ""}">
      <img src="${iconUrl(def?.icon ?? "gold", def?.color ?? "#5d5478")}" alt="" />
      <span>
        <span class="u-name">${done ? esc(u.grants.name) : "???"}</span><br />
        <span class="u-cond">${esc(u.label)}</span>
      </span>
    </div>`;
  }).join("");

  const starterHtml = starters
    .map(
      (d) => `<button class="starter" data-starter="${d.id}"
        aria-pressed="${d.id === chosenStarter}">
      <img src="${iconUrl(d.icon, d.color)}" alt="" />
      <span class="s-name">${esc(d.name)}</span>
    </button>`,
    )
    .join("");

  const s = save.stats;
  overlay().innerHTML = `
    <div class="scrim">
      <div class="panel">
        <div class="eyebrow">Ten minutes down, three Wardens deep</div>
        <h1 class="title">Crypt of the Hollow Lamp</h1>
        <p class="lede">
          You do not swing anything. You walk, and the lamp does the rest.
          Every level is a choice, every pair of maxed items is a weapon that
          stops being fair, and every death buys the next descent.
        </p>

        <div class="statline">
          <span><b>${save.shards}</b>shards</span>
          <span><b>${s.runs}</b>descents</span>
          <span><b>${formatTime(s.bestTime)}</b>deepest</span>
          <span><b>${s.bestLevel}</b>best level</span>
          <span><b>${s.kills}</b>slain</span>
          <span><b>${s.wins}</b>escapes</span>
        </div>

        <h2 class="section">Take this in with you</h2>
        <div class="starters">${starterHtml}</div>

        <div class="row">
          <button class="btn primary" id="btn-descend">Descend</button>
        </div>
        <div class="hint"><span class="kbd">WASD</span> or arrows to move · that is the whole control scheme</div>

        <h2 class="section">Permanent · ${save.shards} shards</h2>
        <div class="shop">${shopHtml}</div>

        <h2 class="section">Locked away</h2>
        <div class="unlocks">${unlockHtml}</div>

        <div class="row">
          <button class="btn" id="btn-wipe">Erase all progress</button>
        </div>
      </div>
    </div>`;

  overlay()
    .querySelectorAll<HTMLButtonElement>("[data-starter]")
    .forEach((btn) =>
      btn.addEventListener("click", () => {
        chosenStarter = btn.dataset.starter ?? "ember";
        renderHub(save, h);
      }),
    );
  overlay()
    .querySelectorAll<HTMLButtonElement>("[data-buy]")
    .forEach((btn) => btn.addEventListener("click", () => h.onBuy(btn.dataset.buy ?? "")));
  document.getElementById("btn-descend")?.addEventListener("click", () => h.onDescend(chosenStarter));
  document.getElementById("btn-wipe")?.addEventListener("click", () => {
    const btn = document.getElementById("btn-wipe") as HTMLButtonElement | null;
    if (!btn) return;
    if (btn.dataset.armed === "1") h.onWipe();
    else {
      btn.dataset.armed = "1";
      btn.textContent = "Press again to erase everything";
    }
  });
};

// -------------------------------------------------------------- run ended --

export type EndHandlers = { onAgain: () => void; onHub: () => void };

export const renderRunEnd = (
  w: World,
  save: MetaSave,
  earned: number,
  won: boolean,
  h: EndHandlers,
): void => {
  const newUnlocks = w.unlockedThisRun
    .map((id) => UNLOCKS.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => !!u);

  const evolvedNames = w.player.weapons
    .map((inst) => WEAPON_BY_ID[inst.id])
    .filter((d) => d?.hidden)
    .map((d) => d!.name);

  const bossesDown = Math.max(0, w.waveIndex - (w.bossAlive ? 1 : 0));

  overlay().innerHTML = `
    <div class="scrim">
      <div class="panel">
        <div class="deaths ${won ? "won" : "lost"}">${won ? "You walked out" : "The lamp goes out"}</div>
        <div class="earned">◆ ${earned} shards carried up</div>

        <div class="statline">
          <span><b>${formatTime(w.time)}</b>survived of ${formatTime(RUN_LENGTH)}</span>
          <span><b>${w.player.level}</b>level</span>
          <span><b>${w.kills}</b>slain</span>
          <span><b>${Math.round(w.damageDealt).toLocaleString()}</b>damage</span>
          <span><b>${bossesDown}/${BOSS_SCHEDULE.length}</b>wardens</span>
        </div>

        ${
          evolvedNames.length > 0
            ? `<h2 class="section">Evolved</h2>
               <div class="statline">${evolvedNames
                 .map((n) => `<span><b>${esc(n)}</b>broken open</span>`)
                 .join("")}</div>`
            : ""
        }

        ${
          newUnlocks.length > 0
            ? `<h2 class="section">Newly unlocked</h2>
               <div class="unlocks">${newUnlocks
                 .map((u) => {
                   const def =
                     u.grants.kind === "weapon"
                       ? WEAPON_BY_ID[u.grants.id]
                       : PASSIVE_BY_ID[u.grants.id];
                   return `<div class="unlock done">
                     <img src="${iconUrl(def?.icon ?? "gold", def?.color ?? "#ffb347")}" alt="" />
                     <span><span class="u-name">${esc(u.grants.name)}</span><br />
                     <span class="u-cond">${esc(u.label)}</span></span>
                   </div>`;
                 })
                 .join("")}</div>`
            : ""
        }

        <div class="row">
          <button class="btn primary" id="btn-again">Descend again</button>
          <button class="btn" id="btn-hub">The crypt (${save.shards} shards)</button>
        </div>
        <div class="hint"><span class="kbd">enter</span> to go straight back down</div>
      </div>
    </div>`;

  document.getElementById("btn-again")?.addEventListener("click", () => h.onAgain());
  document.getElementById("btn-hub")?.addEventListener("click", () => h.onHub());
};
