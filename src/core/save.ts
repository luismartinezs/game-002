import { z } from "zod";
import type { MetaSave } from "./types.ts";

// localStorage is the one place untrusted data enters the game: a save written
// by an older build, hand-edited, or truncated by a full disk all arrive here
// looking like a normal string. Every field carries a `.catch()` default, so a
// bad or missing field falls back instead of throwing away the whole save.

const SAVE_KEY = "hollowlamp.save.v1";
const SAVE_VERSION = 1;

const MetaSaveSchema = z.object({
  version: z.number().catch(SAVE_VERSION),
  shards: z.number().min(0).catch(0),
  upgrades: z.record(z.string(), z.number().min(0)).catch({}),
  unlocks: z.array(z.string()).catch([]),
  stats: z
    .object({
      runs: z.number().min(0).catch(0),
      bestTime: z.number().min(0).catch(0),
      bestLevel: z.number().min(0).catch(0),
      kills: z.number().min(0).catch(0),
      wins: z.number().min(0).catch(0),
      evolutions: z.array(z.string()).catch([]),
    })
    .catch({ runs: 0, bestTime: 0, bestLevel: 0, kills: 0, wins: 0, evolutions: [] }),
});

export const emptySave = (): MetaSave => ({
  version: SAVE_VERSION,
  shards: 0,
  upgrades: {},
  unlocks: [],
  stats: { runs: 0, bestTime: 0, bestLevel: 0, kills: 0, wins: 0, evolutions: [] },
});

export const loadSave = (): MetaSave => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    const parsed = MetaSaveSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return emptySave();
    return { ...emptySave(), ...parsed.data };
  } catch {
    return emptySave();
  }
};

export const writeSave = (save: MetaSave): void => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // A full or disabled localStorage costs the player their meta progress but
    // must never interrupt a run in progress, so the failure is swallowed here.
  }
};

export const wipeSave = (): void => {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* nothing useful to do */
  }
};
