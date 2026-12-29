import type { Shape, Words } from "@tasos/portrait";
import type { Case, Prop } from "./case.js";

/*
 * Made-up portraits: a bust drawn from ovals, and a leaf. Nobody's face: the repository holds no one's.
 */

const ROWS = 54;
const COLS = 88;
const oval = (c: number, r: number, cx: number, cy: number, rx: number, ry: number) => Math.hypot((c - cx) / rx, (r - cy) / ry);
const near = (d: number, edge: number, soft: number) => Math.min(1, Math.max(0, (edge - d) / soft));
/** 0 at the head's middle, 1 at its outline. */
const inHead = (r: number, c: number) => oval(c, r, 43.5, 20, 20, 17.1);
/** The bust's cells, a digit each; "." for null. */
const rowsOf = (digit: (r: number, c: number) => number | null) =>
  Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => {
      const s = digit(r, c);
      return s === null ? "." : Math.round(Math.min(1, Math.max(0, s)) * 35).toString(36);
    }).join(""),
  ).join("\n");

/** A bust, 54 rows of 88 cells: hair, a face with its brows, eyes, nose and mouth, a neck, and shoulders to the foot. */
function bust(): string {
  const strength = (r: number, c: number): number | null => {
    const head = inHead(r, c);
    const neck = r >= 30 && r <= 42 && Math.abs(c - 43.5) <= 9.5;
    const shoulder = r >= 39 && oval(c, r, 43.5, 58, 42, 19) <= 1;
    if (head > 1 && !neck && !shoulder) return null;
    if (head > 1) return shoulder ? 0.62 + 0.3 * near(Math.abs(c - 43.5), 14, 14) * near(r, 48, 8) : 0.34 + 0.3 * near(r, 40, 8);
    // Skin, darker toward the edge; then each feature over it, soft at its rim.
    let s = 0.1 + 0.34 * Math.max(0, head - 0.45);
    const over = (k: number, to: number) => (s = Math.max(s, s + (to - s) * k));
    over(near(oval(c, r, 43.5, 26, 21, 21) * -1, -1, 0.12), 0.95); // hair, above the brow and down both sides
    for (const side of [-1, 1]) {
      over(near(oval(c, r, 43.5 + side * 8.5, 16.5, 5.5, 1.3), 1, 0.35), 0.86); // brow
      over(near(oval(c, r, 43.5 + side * 8.5, 19.5, 3.6, 1.5), 1, 0.4), 0.92); // eye
      over(near(oval(c, r, 43.5 + side * 2.4, 26, 1.6, 0.9), 1, 0.5), 0.6); // nostril
    }
    over(near(oval(c, r, 45.6, 22.5, 1.4, 4), 1, 0.7), 0.4); // the nose's side
    over(near(oval(c, r, 43.5, 30.5, 6.5, 1.3), 1, 0.4), 0.78); // mouth
    return Math.min(1, s);
  };
  return rowsOf(strength);
}

export const bustGrid = bust();

/** From behind the axis the head turns about to the tip of the nose, in glyph widths. */
const BACK = -4;
const FRONT = 36;

/**
 * The bust's shape: a round head with a nose and a chin; the neck and the shoulders keep still, and behind the chin the
 * neck goes on up, in the light it has below.
 */
export const bustShape: Shape = {
  depth: rowsOf((r, c) => {
    const head = inHead(r, c);
    if (head > 1) return null;
    // The crown curves away to nothing; the chin stands out over the neck.
    const across = (c - 43.5) / 20;
    const down = (r - 20) / 17.1;
    const round = 28 * (r < 20 ? Math.sqrt(1 - head * head) : Math.sqrt(1 - across * across) * (1 - 0.35 * down ** 4));
    const nose = 8 * Math.exp(-(((c - 43.5) / 4) ** 2) - ((r - 24) / 4) ** 2);
    return (round + nose - BACK) / (FRONT - BACK);
  }),
  back: BACK,
  front: FRONT,
  col: 43.5,
  row: 22,
  from: 150,
  behind: rowsOf((r, c) => (inHead(r, c) <= 1 && r >= 28 && Math.abs(c - 43.5) <= 9.5 ? 0.34 : null)),
};

/** A gardener's words, one or more of every kind. */
export const bustWords: Words = [
  ["PLANTS WHAT LASTS", "statement"],
  ["ROBIN", "name"],
  ["HEAD GARDENER", "role"],
  ["PRUNING", "skill"],
  ["THE WALLED GARDEN", "client"],
  ["SOIL", "skill"],
  ["SEED KEEPER", "role"],
  ["GRAFTING", "skill"],
  ["THE ORCHARD", "client"],
  ["COMPOST", "skill"],
  ["THE LONG BORDER", "client"],
];

/** A leaf, 24 rows of 40 cells, dark along its veins: a portrait needn't be a face. */
const leafGrid = Array.from({ length: 24 }, (_, r) =>
  Array.from({ length: 40 }, (_, c) => {
    const across = Math.abs(c - 19.5) / 16;
    const half = Math.sin((Math.PI * (r + 1)) / 25) ** 0.8;
    if (across > half) return ".";
    const vein = across < 0.05 || (r + Math.round(across * 9)) % 5 === 0;
    return Math.round((vein ? 0.95 : 0.3 + 0.25 * across) * 35).toString(36);
  }).join(""),
).join("\n");

const words = bustWords as unknown as Prop;
const shape = bustShape as unknown as Prop;
const seen = { ...bustShape, lens: 1.5 } as unknown as Prop;

/**
 * At rest: the bust as strong as a hero's, the same on a dark page in the light weight, the bust again with depth of field
 * and words that turn over, and the leaf at full strength.
 */
export const wordPortrait: Case[] = [
  { name: "bust", props: { grid: bustGrid, words, shape, light: 0.6, label: "A gardener, drawn in the words of a garden" } },
  { name: "dark", props: { grid: bustGrid, words, shape, light: 0.6, label: "A gardener, drawn in the words of a garden" }, theme: "dark" },
  { name: "depth", props: { grid: bustGrid, words, shape: seen, roll: true, light: 0.6, label: "A gardener, drawn in the words of a garden" } },
  { name: "leaf", props: { grid: leafGrid, words, label: "A leaf, drawn in the words of a garden" } },
];
