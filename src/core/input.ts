import { norm, type Vec } from "./math.ts";

// Input is read once per frame from a single held set of keys. Keeping it in
// one module-level object means the simulation never touches DOM events.

const held = new Set<string>();
const pressedThisFrame = new Set<string>();
let anyKeyFlag = false;

const MOVE_KEYS: Record<string, Vec> = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export const attachInput = (target: Window): void => {
  target.addEventListener("keydown", (e) => {
    const ev = e as KeyboardEvent;
    if (ev.repeat) return;
    // The arrow keys and space scroll the page by default, which yanks the
    // canvas out of view mid-run.
    if (ev.code.startsWith("Arrow") || ev.code === "Space") ev.preventDefault();
    held.add(ev.code);
    pressedThisFrame.add(ev.code);
    anyKeyFlag = true;
  });
  target.addEventListener("keyup", (e) => held.delete((e as KeyboardEvent).code));
  target.addEventListener("blur", () => held.clear());
};

/** Movement direction from WASD/arrows, normalised so diagonals are not faster. */
export const readMove = (): Vec => {
  let x = 0;
  let y = 0;
  for (const code of held) {
    const d = MOVE_KEYS[code];
    if (d) {
      x += d.x;
      y += d.y;
    }
  }
  const pads = navigator.getGamepads?.() ?? [];
  for (const pad of pads) {
    if (!pad) continue;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    if (Math.hypot(ax, ay) > 0.25) {
      x += ax;
      y += ay;
    }
  }
  return norm(x, y);
};

export const isHeld = (code: string): boolean => held.has(code);

export const wasPressed = (code: string): boolean => pressedThisFrame.has(code);

export const anyKey = (): boolean => anyKeyFlag;

/** Called at the end of every frame, after all systems have read the edge state. */
export const clearFrameInput = (): void => {
  pressedThisFrame.clear();
  anyKeyFlag = false;
};

/** Digits 1-6 select a level-up card; returns -1 when none was pressed. */
export const readNumberKey = (): number => {
  for (let i = 1; i <= 6; i++) {
    if (pressedThisFrame.has(`Digit${i}`)) return i - 1;
  }
  return -1;
};
