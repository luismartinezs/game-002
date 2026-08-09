# Crypt of the Hollow Lamp

A ten-minute survivors-like for the browser. You never attack. You walk, your
weapons fire on their own, and every level-up is a choice about what the run
becomes. Maxing a weapon and its paired passive fuses them into something that
stops being fair.

```sh
bun install
bun run dev     # http://localhost:3000, or PORT=3777 bun run dev
```

Move with WASD or the arrow keys. That is the entire control scheme. On a
level-up, click a card or press its number; `R` rerolls; hold shift and press a
number to banish that card for the rest of the descent.

## What a descent looks like

Ten minutes, three Wardens. The first arrives at 3:20, the second at 6:40, and
the third at 10:00; killing the third is how you walk out. Between them the
crowd thickens on a curve that starts gentle and turns sharply upward after the
four minute mark, because by then a working build kills faster than any steady
rate can feed it.

Death is not a loss. Shards collected during a descent are carried up and spent
in the crypt on permanent upgrades, so runs three and ten are meaningfully
different from run one. With nothing bought, an unfocused build dies somewhere
between four and six minutes. With a handful of ranks in Might, Vigor and
Alacrity, the same build walks out.

## The evolutions

The whole game points at these. Take a weapon to level 8 while holding its
paired passive at max, and the two fuse on the spot.

| Weapon | Passive | Becomes |
| --- | --- | --- |
| Ember Bolt | Tinderbox | **Wildfire**, whose kills throw three more embers |
| Rusted Blade | Whetstone | **Choir of Edges**, which swings all the way around |
| Warding Runes | Loadstone | **Sundial**, eight stones that scorch the floor |
| Frost Nova | Cold Iron | **Absolute Zero**, and anything killed frozen shatters |
| Lightning Sigil | Conductor | **Storm Crown**, whose strikes jump four more times |
| Bone Shrapnel | Ossuary | **Marrow Storm**, splinters in every direction |
| Toxic Bloom | Cracked Hourglass | **Plaguegarden**, pools that seed more pools |
| Hollow Wisp | Vagrant's Bell | **The Hollow King**, three of them, not small |

Five of the eight weapons and one passive start locked. The level-up screen
names the pairs still open to you, so the combination is discoverable without
being handed over.

## How the code is laid out

Plain TypeScript, no framework, one dependency (`zod`, used only to validate the
save file — the one place untrusted data enters the program).

```
index.ts              Bun.serve, HTML entry point, no build step
src/core/             types, seeded RNG, vector maths, input, save schema
src/content/          weapons, passives, enemies, meta upgrades, unlocks
src/sim/              the simulation: step, combat, AI, spawn director, level-ups
src/render/           pixel art data, sprite baking, the three-pass renderer
src/ui/               HUD and full-screen panels, as DOM over the canvas
scripts/              sprite validation, runs without a browser
```

Three things are worth knowing before changing anything:

1. **Weapons only spawn things.** A weapon never applies damage itself. It
   creates projectiles and hazards, and `sim/combat.ts` resolves every hit
   through one function, so crits, armour, freezing and the kill rewards are
   written once.
2. **Player stats are always recomputed, never edited.** Taking a passive calls
   `refreshStats`, which rebuilds the whole stat block from base + permanent
   upgrades + passives. No bonus can be applied twice.
3. **The renderer draws in three passes.** The lit world first, then a
   half-resolution lightmap multiplied over it, then everything that glows drawn
   additively on top. Anything in the first pass can be swallowed by the dark;
   anything in the third always shines. That is why enemy projectiles are drawn
   as hollow rings with a hard edge and the player's as solid white-cored
   blooms: on a busy screen the difference has to be readable at a glance.

The art is stored as character grids in `src/render/spriteData.ts`, one
character per pixel against a shared palette. `bun run scripts/check-sprites.ts`
validates every sprite without needing a browser, and `bun run check` runs that
plus a type check.

## Tuning

Difficulty lives in four functions at the bottom of `src/content/enemies.ts`:
`hpScale`, `dmgScale`, `spawnRate` and `maxAlive`. Pressure is roughly spawn
rate multiplied by enemy health, which runs from about 8 at the door to about
350 at the end.

A live run is reachable from the console as `window.__crypt`, which exposes
`advance(seconds, move)` to run the simulation without waiting for real time,
`pick(index)` to take a level-up card, and `startRun(weaponId)`. That is how the
balance above was measured: a bot that kites away from the crowd, plays several
hundred descents, and reports where it died.
