import { TAU } from "../core/math.ts";

// Card icons, drawn with shapes rather than stored as art. Each one reuses the
// same silhouette its weapon puts on screen, so a card is recognisable as the
// thing it gives you before you have read the name.

const cache = new Map<string, string>();
const SIZE = 40;

type P = CanvasRenderingContext2D;

const circle = (c: P, x: number, y: number, r: number, fill: string): void => {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
};

const ring = (c: P, x: number, y: number, r: number, width: number, stroke: string): void => {
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
};

const diamond = (c: P, x: number, y: number, w: number, h: number, fill: string): void => {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y - h);
  c.lineTo(x + w, y);
  c.lineTo(x, y + h);
  c.lineTo(x - w, y);
  c.closePath();
  c.fill();
};

const poly = (c: P, pts: [number, number][], fill: string): void => {
  c.fillStyle = fill;
  c.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.closePath();
  c.fill();
};

const bolt = (c: P, x: number, y: number, s: number, fill: string): void => {
  poly(
    c,
    [
      [x + s * 0.2, y - s],
      [x - s * 0.5, y + s * 0.1],
      [x - s * 0.05, y + s * 0.1],
      [x - s * 0.25, y + s],
      [x + s * 0.5, y - s * 0.15],
      [x + s * 0.02, y - s * 0.15],
    ],
    fill,
  );
};

const star = (c: P, x: number, y: number, r: number, points: number, fill: string): void => {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.42;
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
};

const glow = (c: P, x: number, y: number, r: number, color: string): void => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
};

const paint = (c: P, id: string, color: string): void => {
  const m = SIZE / 2;
  const W = "#ffffff";
  switch (id) {
    case "ember":
      glow(c, m, m, 17, color);
      circle(c, m, m, 7, color);
      circle(c, m - 2, m - 2, 3, W);
      break;
    case "wildfire":
      glow(c, m, m, 19, color);
      circle(c, m, m, 6, color);
      circle(c, m - 11, m - 8, 3.5, color);
      circle(c, m + 11, m - 6, 3.5, color);
      circle(c, m + 2, m + 12, 3.5, color);
      circle(c, m - 1, m - 1, 2.5, W);
      break;
    case "blade":
      poly(c, [[m - 13, m + 12], [m + 10, m - 13], [m + 14, m - 9], [m - 9, m + 14]], color);
      poly(c, [[m - 13, m + 12], [m - 6, m + 6], [m - 9, m + 14]], "#8e6334");
      break;
    case "choir":
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        poly(
          c,
          [
            [m + Math.cos(a) * 6, m + Math.sin(a) * 6],
            [m + Math.cos(a) * 17, m + Math.sin(a) * 17],
            [m + Math.cos(a + 0.35) * 15, m + Math.sin(a + 0.35) * 15],
          ],
          color,
        );
      }
      circle(c, m, m, 4, W);
      break;
    case "runes":
      ring(c, m, m, 12, 1.5, color + "80");
      diamond(c, m, m - 12, 4, 5, color);
      diamond(c, m + 10, m + 6, 4, 5, color);
      diamond(c, m - 10, m + 6, 4, 5, color);
      break;
    case "sundial":
      ring(c, m, m, 14, 1.5, color + "80");
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        diamond(c, m + Math.cos(a) * 14, m + Math.sin(a) * 14, 3.2, 4, color);
      }
      circle(c, m, m, 3.5, W);
      break;
    case "nova":
      ring(c, m, m, 15, 2.5, color);
      ring(c, m, m, 9, 2, color + "aa");
      circle(c, m, m, 3.5, W);
      break;
    case "zero":
      ring(c, m, m, 16, 2.5, color);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        c.strokeStyle = color;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(m, m);
        c.lineTo(m + Math.cos(a) * 13, m + Math.sin(a) * 13);
        c.stroke();
      }
      circle(c, m, m, 3, W);
      break;
    case "sigil":
      glow(c, m, m, 18, color);
      bolt(c, m, m, 15, color);
      bolt(c, m, m, 9, W);
      break;
    case "storm":
      glow(c, m, m, 19, color);
      bolt(c, m - 8, m, 12, color);
      bolt(c, m + 8, m - 2, 10, color);
      bolt(c, m + 1, m + 4, 8, W);
      break;
    case "shrapnel":
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.34;
        const d = 9 + (i % 2) * 5;
        c.save();
        c.translate(m + Math.cos(a) * d, m + Math.sin(a) * d + 6);
        c.rotate(a);
        c.fillStyle = color;
        c.fillRect(-5, -1.4, 10, 2.8);
        c.fillRect(-6, -3, 2.4, 6);
        c.fillRect(3.6, -3, 2.4, 6);
        c.restore();
      }
      break;
    case "marrow":
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        c.save();
        c.translate(m + Math.cos(a) * 12, m + Math.sin(a) * 12);
        c.rotate(a);
        c.fillStyle = color;
        c.fillRect(-5, -1.3, 10, 2.6);
        c.fillRect(-6, -2.6, 2.2, 5.2);
        c.fillRect(3.8, -2.6, 2.2, 5.2);
        c.restore();
      }
      break;
    case "bloom":
      c.globalAlpha = 0.75;
      circle(c, m, m + 3, 14, color);
      c.globalAlpha = 1;
      circle(c, m - 5, m + 1, 4, "#24593f");
      circle(c, m + 6, m + 5, 3, "#24593f");
      circle(c, m + 1, m - 5, 2.5, "#24593f");
      break;
    case "plague":
      c.globalAlpha = 0.6;
      circle(c, m - 6, m + 4, 11, color);
      circle(c, m + 8, m + 2, 8, color);
      circle(c, m + 1, m - 8, 7, color);
      c.globalAlpha = 1;
      circle(c, m - 6, m + 4, 3, "#24593f");
      circle(c, m + 8, m + 2, 2.5, "#24593f");
      break;
    case "wisp":
      glow(c, m, m - 2, 16, color);
      circle(c, m, m - 2, 6, color);
      circle(c, m - 2, m - 4, 2.5, W);
      poly(c, [[m - 5, m + 4], [m + 5, m + 4], [m, m + 14]], color + "aa");
      break;
    case "king":
      glow(c, m, m - 2, 18, color);
      circle(c, m, m, 7, color);
      poly(c, [[m - 9, m - 5], [m - 5, m - 13], [m, m - 6], [m + 5, m - 13], [m + 9, m - 5]], color);
      circle(c, m - 2, m + 1, 2.2, W);
      break;

    // --- passives ---
    case "whetstone":
      poly(c, [[m - 12, m + 8], [m + 4, m - 12], [m + 12, m - 6], [m - 4, m + 12]], "#aab2c6");
      c.fillStyle = color;
      c.fillRect(m - 14, m + 8, 26, 4);
      break;
    case "tinderbox":
      poly(c, [[m, m - 14], [m + 8, m - 2], [m + 5, m + 10], [m - 5, m + 10], [m - 8, m - 2]], color);
      poly(c, [[m, m - 5], [m + 4, m + 2], [m, m + 9], [m - 4, m + 2]], "#ffe27a");
      break;
    case "coldiron":
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        c.strokeStyle = color;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(m - Math.cos(a) * 13, m - Math.sin(a) * 13);
        c.lineTo(m + Math.cos(a) * 13, m + Math.sin(a) * 13);
        c.stroke();
      }
      circle(c, m, m, 3.5, W);
      break;
    case "loadstone":
      poly(c, [[m, m - 13], [m + 6, m - 4], [m + 3, m + 13], [m - 3, m + 13], [m - 6, m - 4]], color);
      poly(c, [[m, m - 13], [m + 3, m - 6], [m - 3, m - 6]], W);
      break;
    case "conductor":
      circle(c, m, m, 5, color);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        circle(c, m + Math.cos(a) * 13, m + Math.sin(a) * 13, 2.8, color);
      }
      circle(c, m - 1, m - 1, 2, W);
      break;
    case "ossuary":
      circle(c, m, m - 3, 9, color);
      c.fillStyle = "#14101c";
      c.fillRect(m - 6, m - 5, 4, 4);
      c.fillRect(m + 2, m - 5, 4, 4);
      c.fillStyle = color;
      c.fillRect(m - 7, m + 6, 14, 5);
      c.fillStyle = "#14101c";
      c.fillRect(m - 3, m + 6, 1.6, 5);
      c.fillRect(m + 1.4, m + 6, 1.6, 5);
      break;
    case "censer":
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(m, m - 15);
      c.lineTo(m, m - 6);
      c.stroke();
      poly(c, [[m - 9, m - 6], [m + 9, m - 6], [m + 6, m + 8], [m - 6, m + 8]], color);
      circle(c, m, m + 12, 3, "#9ee86b");
      break;
    case "bellclap":
      poly(c, [[m, m - 13], [m + 10, m + 4], [m - 10, m + 4]], color);
      c.fillStyle = color;
      c.fillRect(m - 12, m + 4, 24, 3);
      circle(c, m, m + 10, 3, color);
      break;
    case "talisman":
      poly(c, [[m, m - 13], [m + 11, m - 4], [m + 7, m + 12], [m - 7, m + 12], [m - 11, m - 4]], color);
      c.fillStyle = "#14101c";
      c.fillRect(m - 2, m - 6, 4, 13);
      c.fillRect(m - 7, m - 1, 14, 4);
      break;
    case "hourglass":
      poly(c, [[m - 10, m - 13], [m + 10, m - 13], [m + 1, m], [m + 10, m + 13], [m - 10, m + 13], [m - 1, m]], color);
      c.fillStyle = "#ffe27a";
      c.fillRect(m - 5, m + 6, 10, 5);
      break;
    case "greed":
      circle(c, m + 5, m + 4, 8, color);
      circle(c, m - 6, m + 6, 7, color);
      circle(c, m - 1, m - 6, 7, color);
      circle(c, m - 3, m - 8, 2.4, W);
      break;

    // --- consolation cards ---
    case "heal":
      c.fillStyle = color;
      c.fillRect(m - 4, m - 13, 8, 26);
      c.fillRect(m - 13, m - 4, 26, 8);
      break;
    case "gold":
      circle(c, m, m, 12, color);
      circle(c, m, m, 8, "#ffe27a");
      c.fillStyle = "#8e6334";
      c.fillRect(m - 1.5, m - 6, 3, 12);
      break;
    default:
      star(c, m, m, 13, 5, color);
      break;
  }
};

/** Returns a data URL for the icon, drawn once and cached for the session. */
export const iconUrl = (id: string, color: string): string => {
  const key = `${id}|${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const c = canvas.getContext("2d");
  if (!c) return "";
  c.lineJoin = "round";
  c.lineCap = "round";
  paint(c, id, color);
  const url = canvas.toDataURL();
  cache.set(key, url);
  return url;
};
