// Validates the hand-drawn pixel art without needing a browser.
//   bun run scripts/check-sprites.ts
import { ALL_SPRITES, validateSprites } from "../src/render/spriteData.ts";

const problems = validateSprites();

if (problems.length > 0) {
  console.error(`${problems.length} sprite problem(s):`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}

const count = Object.keys(ALL_SPRITES).length;
const dims = Object.entries(ALL_SPRITES)
  .map(([n, r]) => `${n} ${r[0]!.length}x${r.length}`)
  .join(", ");
console.log(`${count} sprites OK: ${dims}`);
