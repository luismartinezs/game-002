// Hand-drawn pixel art, stored as one character per pixel.
//
// Every sprite indexes into PALETTE below, and "." means transparent. Keeping
// the art as plain strings means it can be checked without a browser: the
// script at scripts/check-sprites.ts imports this file and fails the build if a
// row is the wrong length or uses a colour that is not in the palette.

export const PALETTE: Record<string, string> = {
  "1": "#14101c", // outline / near black
  "2": "#241d33", // deep shadow
  "3": "#3d3554", // stone dark
  "4": "#5d5478", // stone mid
  "5": "#8a819c", // stone light
  "6": "#cfc6b4", // bone
  "7": "#f6f1e2", // highlight
  "8": "#7a2530", // dried blood
  "9": "#c33a3a", // red
  a: "#f2703f", // ember orange
  b: "#ffb347", // torch
  c: "#ffe27a", // candle yellow
  d: "#24593f", // rot green dark
  e: "#4fa863", // rot green
  f: "#9ee86b", // lime
  g: "#1c3f6e", // abyss blue
  h: "#3a86c8", // blue
  i: "#74d8f2", // cyan
  j: "#3b2458", // violet dark
  k: "#7d45b5", // violet
  l: "#c884ee", // violet light
  m: "#4a3320", // wood dark
  n: "#8e6334", // wood
  o: "#c9964f", // wood light / brass
  p: "#23232f", // iron dark
  q: "#5f6577", // iron
  r: "#aab2c6", // iron light
  s: "#6b1f47", // wine
};

export type SpriteSource = readonly string[];

// --- The player ------------------------------------------------------------

export const SPR_PLAYER: SpriteSource = [
  ".....1111.....",
  "...11kkkk11...",
  "..1kkllllkk1..",
  "..1kl111111k1.",
  "..1kl1i11i1k1.",
  "..1kl111111k1.",
  "..1kkllllkkk1.",
  ".1kkkkkkkkkk1.",
  ".1kkk6666kkk1.",
  ".1kkkkkkkkkk1.",
  ".1jkkkkkkkkj1.",
  ".1jjkkkkkkjj1.",
  "..1jjjjjjjj1..",
  "..1m11..11m1..",
  "...11....11...",
  "..............",
];

// A second frame with the legs swapped, so walking reads as motion.
export const SPR_PLAYER_WALK: SpriteSource = [
  "..............",
  ".....1111.....",
  "...11kkkk11...",
  "..1kkllllkk1..",
  "..1kl111111k1.",
  "..1kl1i11i1k1.",
  "..1kl111111k1.",
  "..1kkllllkkk1.",
  ".1kkkkkkkkkk1.",
  ".1kkk6666kkk1.",
  ".1kkkkkkkkkk1.",
  ".1jkkkkkkkkj1.",
  ".1jjkkkkkkjj1.",
  "..1jjjjjjjj1..",
  "...1m1..1m1...",
  "...11....11...",
];

// --- Enemies ---------------------------------------------------------------

export const SPR_RAT: SpriteSource = [
  "............",
  "...1....1...",
  "..1n1..1n1..",
  "..1nn11nn1..",
  ".1nnnnnnnn1.",
  ".1n9nnnn9n1.",
  ".1nnnnnnnn1.",
  ".1nn6666nn1.",
  "..1nnnnnn1..",
  "...111111...",
];

export const SPR_BAT: SpriteSource = [
  "..............",
  ".1..........1.",
  ".11........11.",
  ".1j1......1j1.",
  ".1jj1.11.1jj1.",
  ".1jjj1kk1jjj1.",
  "..1jjjkkkjjj1.",
  "..11jj9kk9jj1.",
  "....1jkkkkj1..",
  ".....111111...",
];

export const SPR_SLIME: SpriteSource = [
  "............",
  "....1111....",
  "..11eeee11..",
  ".1eeeeeeee1.",
  ".1e7eeee7e1.",
  "1eeeeeeeeee1",
  "1ee1eeee1ee1",
  "1eeeeeeeeee1",
  "1eee1111eee1",
  ".1eeeeeeee1.",
  "..11eeee11..",
  "....1111....",
];

export const SPR_SKELETON: SpriteSource = [
  "............",
  "...111111...",
  "..16666661..",
  ".1666666661.",
  ".1611661161.",
  ".1666666661.",
  "..16116611..",
  "...111111...",
  "...166661...",
  "..161661161.",
  "..16111161..",
  "...166661...",
  "...16..61...",
  "...11..11...",
];

export const SPR_GHOUL: SpriteSource = [
  "..............",
  "....111111....",
  "...1dddddd1...",
  "..1dd9dd9dd1..",
  "..1dddddddd1..",
  "..1d1dddd1d1..",
  "...1dddddd1...",
  ".11dddddddd11.",
  "1ddddddddddd1.",
  "1dd1dddddd1d1.",
  ".1dddddddddd1.",
  "..1ddd11ddd1..",
  "..1dd1..1dd1..",
  "..111....111..",
];

export const SPR_SPITTER: SpriteSource = [
  "..............",
  ".....1111.....",
  "...11gggg11...",
  "..1gghhhhgg1..",
  "..1gh1ii1hg1..",
  "..1ghhiihhg1..",
  "...1ghhhhg1...",
  "..11gggggg11..",
  ".1ggghhhhggg1.",
  ".1gghhhhhhgg1.",
  ".1gggghhgggg1.",
  "..1gggggggg1..",
  "...11gggg11...",
  ".....1111.....",
];

export const SPR_WRAITH: SpriteSource = [
  ".....1111.....",
  "...11llll11...",
  "..1llllllll1..",
  ".1ll111111ll1.",
  ".1l1i1..1i1l1.",
  ".1ll111111ll1.",
  ".1llllllllll1.",
  ".1kkllllllkk1.",
  "..1kkkkkkkk1..",
  "..1kkkkkkkk1..",
  "...1kkkkkk1...",
  "...1jkkkkj1...",
  "....1jjjj1....",
  "....1j11j1....",
  ".....1..1.....",
  "..............",
];

export const SPR_BRUTE: SpriteSource = [
  "..................",
  "......111111......",
  "....11qqqqqq11....",
  "...1qqrrrrrrqq1...",
  "...1qr111111rq1...",
  "...1qr199119q1....",
  "...1qrrrrrrrrq1...",
  "..1qqrrrrrrrrqq1..",
  ".1qqqrrrrrrrqqqq1.",
  "1qqqqqrrrrrrqqqq1.",
  "1qqqqqqqqqqqqqqq1.",
  "1qq1qqqqqqqqq1qq1.",
  ".1qqqqqqqqqqqqq1..",
  "..1qqqq1111qqqq1..",
  "...1qqq1..1qqq1...",
  "...1qq1....1qq1...",
  "...1111....1111...",
  "..................",
];

export const SPR_BOSS: SpriteSource = [
  "....................",
  ".11..............11.",
  ".1o..............o1.",
  ".1o1............1o1.",
  ".1oo1..111111..1oo1.",
  ".1oo116666666611oo1.",
  "..1oo1666666661oo1..",
  "...1666666666661....",
  "...1661166661166....",
  "...1691166661196....",
  "...1661166661166....",
  "...1666666666661....",
  "...1666666666661....",
  "....16661111666.....",
  "....1661661661......",
  "....16666666661.....",
  ".....1661661661.....",
  ".....11111111111....",
  "......111111111.....",
  "....................",
];

// --- Pickups ---------------------------------------------------------------

export const SPR_GEM: SpriteSource = [
  "..1111..",
  ".1iiii1.",
  "1ii77ii1",
  "1iiiiii1",
  "1iiiiii1",
  ".1iiii1.",
  "..1ii1..",
  "...11...",
];

export const SPR_COIN: SpriteSource = [
  "..1111..",
  ".1cccc1.",
  "1cc77cc1",
  "1c7cc7c1",
  "1c7cc7c1",
  "1cc77cc1",
  ".1cccc1.",
  "..1111..",
];

export const SPR_HEART: SpriteSource = [
  "..11..11..",
  ".19911991.",
  "1999999991",
  "1997799991",
  "1999999991",
  ".199999991",
  "..1999991.",
  "...199991.",
  "....1991..",
  ".....11...",
];

export const SPR_CHEST: SpriteSource = [
  "................",
  "....11111111....",
  "...1nnnnnnnn1...",
  "..1noooooooon1..",
  "..1nooooooooo1..",
  "..1nnnnnnnnnn1..",
  ".1oooooooooooo1.",
  ".1oon111111noo1.",
  ".1oon1cccc1noo1.",
  ".1oon111111noo1.",
  ".1oooooooooooo1.",
  ".1nnnnnnnnnnnn1.",
  "..111111111111..",
  "................",
];

export const SPR_MAGNET: SpriteSource = [
  "..111111..",
  ".1hhhhhh1.",
  "1hh1111hh1",
  "1hh1..1hh1",
  "1hh1..1hh1",
  "1hh1..1hh1",
  "1991..1991",
  "1991..1991",
  "1111..1111",
  "..........",
];

export const SPR_BOMB: SpriteSource = [
  "........11..",
  ".......1c1..",
  "......1c1...",
  "...1111.....",
  "..1pppp11...",
  ".1pppppp1...",
  "1pppp7ppp1..",
  "1pppppppp1..",
  "1pppppppp1..",
  ".1pppppp1...",
  "..11pppp1...",
  "....1111....",
];

// --- Scenery ---------------------------------------------------------------

export const SPR_TORCH: SpriteSource = [
  "...11...",
  "..1cc1..",
  "..1cb1..",
  "..1bb1..",
  "...11...",
  "..1mm1..",
  "..1mm1..",
  "..1nn1..",
  "..1mm1..",
  "..1nn1..",
  "..1mm1..",
  "..1nn1..",
  "..1mm1..",
  "...11...",
];

export const SPR_SKULL: SpriteSource = [
  "..1111..",
  ".166661.",
  "16116611",
  "16666661",
  "16116611",
  ".166661.",
  "..1111..",
  "........",
];

export const SPR_BONES: SpriteSource = [
  "............",
  ".11......11.",
  "1661....1661",
  ".1666666661.",
  ".1666666661.",
  "1661....1661",
  ".11......11.",
  "............",
];

export const SPR_RUBBLE: SpriteSource = [
  "............",
  "...11..111..",
  "..144114441.",
  ".14444144441",
  "14444144441.",
  ".1444111441.",
  "..111..111..",
  "............",
];

export const ALL_SPRITES: Record<string, SpriteSource> = {
  player: SPR_PLAYER,
  playerWalk: SPR_PLAYER_WALK,
  rat: SPR_RAT,
  bat: SPR_BAT,
  slime: SPR_SLIME,
  skeleton: SPR_SKELETON,
  ghoul: SPR_GHOUL,
  spitter: SPR_SPITTER,
  wraith: SPR_WRAITH,
  brute: SPR_BRUTE,
  boss: SPR_BOSS,
  gem: SPR_GEM,
  coin: SPR_COIN,
  heart: SPR_HEART,
  chest: SPR_CHEST,
  magnet: SPR_MAGNET,
  bomb: SPR_BOMB,
  torch: SPR_TORCH,
  skull: SPR_SKULL,
  bones: SPR_BONES,
  rubble: SPR_RUBBLE,
};

/**
 * Returns a list of problems, one string each, and an empty list when the art
 * is well formed. Called by the check script and once at start-up in dev.
 */
export const validateSprites = (): string[] => {
  const problems: string[] = [];
  for (const [name, rows] of Object.entries(ALL_SPRITES)) {
    if (rows.length === 0) {
      problems.push(`${name}: empty sprite`);
      continue;
    }
    const w = rows[0]!.length;
    rows.forEach((row, y) => {
      if (row.length !== w) {
        problems.push(`${name}: row ${y} is ${row.length} wide, expected ${w}`);
      }
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]!;
        if (ch !== "." && !PALETTE[ch]) {
          problems.push(`${name}: row ${y} col ${x} uses unknown colour "${ch}"`);
        }
      }
    });
  }
  return problems;
};
