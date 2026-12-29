/*
 * The portrait's depth of field. A letter is as large as the camera would see it where it is: the nose's are the
 * largest, the shoulders' the smallest, and they change as the head turns. The face is in focus, and what stands behind
 * it goes soft. Each keeps its place: only its size, its sharpness and its ink follow. Pure: tested on its own.
 */
import type { Shape } from "./types.js";

/** The largest a letter gets, against its line's height: a little more and two would touch. */
export const MOST = 1.18;
/** How many steps out of focus the farthest letters are: 0 is sharp. */
export const SOFTEST = 4;
/** How far the ink of the softest letters spreads, as a share of their line's height. */
export const BLUR = 0.08;

const FACE = 2 / 3; // the depth that is drawn at FACE_SIZE, as a share of the way from the head's back to its front: the eyes and the cheeks
const FACE_SIZE = 1;
const FOCUS = 0.43; // what is farther back than this starts to go soft, and
const LOST = -0.19; // here, behind the head, it is as soft as it gets
const NEAR_INK = 0.6; // a large letter is stronger still, and
const TONE = -1.6; // a small one in focus gets back all but the last of what its size takes from it: a hollow of the face is as dark as it was;
const FAR_INK = -0.4; // behind the face it gets back a part of it: what is far is fainter,
const FADES = 3; // and is so this much sooner than it is at its softest

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** What a depth, in glyph widths in front of the head's axis, does to a letter there. */
export type Lens = (depth: number) => { size: number; soft: number; ink: number };

/** How many steps a letter's size goes in, from the farthest to the nearest: each size is drawn once, and copied. */
export const LEVELS = 20;
/** The lens in steps: what it does at each, and which one a depth is at. */
export function levelsOf(lens: Lens, shape: Shape) {
  const range = shape.front - shape.back;
  const far = shape.back - range / 2;
  const step = (shape.front - far) / (LEVELS - 1);
  return {
    each: Array.from({ length: LEVELS }, (_, k) => lens(far + k * step)),
    of: (depth: number) => clamp(Math.round((depth - far) / step), 0, LEVELS - 1),
  };
}

/** The lens a shape asks for, or null: every letter alike. */
export function lensOf(shape: Shape | undefined): Lens | null {
  const strength = shape?.lens;
  if (!shape || !strength || !(strength > 0)) return null;
  const range = shape.front - shape.back;
  const close = 1 / (shape.from ?? Infinity);
  const away = (depth: number) => Math.max(0.1, 1 - depth * close); // how far from the camera, as a share of the axis's distance
  const face = away(shape.back + FACE * range);
  return (depth) => {
    const size = Math.min(MOST, FACE_SIZE * (face / away(depth)) ** strength);
    const share = (depth - shape.back) / range;
    const out = clamp((FOCUS - share) / (FOCUS - LOST), 0, 1);
    return {
      size,
      soft: Math.round(out * SOFTEST),
      ink: size ** (size < 1 ? TONE + (FAR_INK - TONE) * Math.min(1, out * FADES) : NEAR_INK),
    };
  };
}
