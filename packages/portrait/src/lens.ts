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
const FACE_SIZE = 1.05;
const FOCUS = 0.43; // what is farther back than this starts to go soft, and
const LOST = -0.19; // here, behind the head, it is as soft as it gets
const NEAR_INK = 0.6; // a large letter is stronger still, and
const FAR_INK = -0.4; // a small one gets back a part of what its size takes from it: what is far is fainter
const KEPT = 1.15; // a hollow's letters get back this much of it, where 2 is all: small and strong, and a little lighter as a whole

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/**
 * What a letter is like, `depth` glyph widths in front of the head's axis: its size, how many steps out of focus it is
 * and how much of its strength it has. In a hollow of the face, `hollow` deep, it is as small as if it were that much
 * farther back, and for that stronger; it is as sharp as the face.
 */
export type Lens = (depth: number, hollow?: number) => { size: number; soft: number; ink: number };

/** How many sizes letters come in, from the farthest's to the largest: each is drawn once, and copied. */
export const SIZES = 20;
/** Those sizes, and which one is nearest to a size. */
export function sizesOf(lens: Lens, shape: Shape) {
  const least = lens(shape.back - (shape.front - shape.back) / 2).size;
  const step = (MOST - least) / (SIZES - 1);
  return {
    each: Array.from({ length: SIZES }, (_, k) => least + k * step),
    of: (size: number) => clamp(Math.round((size - least) / step), 0, SIZES - 1),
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
  const sizeAt = (depth: number) => Math.min(MOST, FACE_SIZE * (face / away(depth)) ** strength);
  return (depth, hollow = 0) => {
    const own = sizeAt(depth);
    const size = hollow ? sizeAt(depth - hollow) : own;
    const out = (FOCUS - (depth - shape.back) / range) / (FOCUS - LOST);
    return { size, soft: Math.round(clamp(out, 0, 1) * SOFTEST), ink: own ** (own < 1 ? FAR_INK : NEAR_INK) * (own / size) ** KEPT };
  };
}
