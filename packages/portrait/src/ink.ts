/*
 * Letters mixed into a picture in memory. While the portrait moves, thousands of them change at every frame: mixed here
 * and handed to the canvas as one picture, they cost a seventh of what copying each onto it does, on a computer whose
 * browser draws without the help of a graphics card. mixIn is pure: tested on its own.
 */

/** A row of signs, `wide` pixels in all, each in a box of `w` by `h`: how much of a letter's ink each pixel has, 0 to 255. */
export type Mask = { on: Uint8Array; w: number; h: number; wide: number };
/** A picture, a number a pixel: its red, green and blue, then its opacity, always whole. */
export type Pixels = { px: Uint32Array; w: number; h: number };
/** A part of a picture, in whole pixels; its right and its foot are the first outside it. */
export type Part = { left: number; top: number; right: number; foot: number };

/** A colour written #rrggbb, as a picture's pixel. */
export const packed = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return new Uint32Array(Uint8Array.of(r, g, b, 255).buffer)[0];
};

/**
 * Whether a canvas tells a page what is on it. Against fingerprinting some browsers give back white, or noise, and
 * letters mixed from that would be blocks. A step or two off, as others give, can't be seen.
 */
export function readsTrue(): boolean {
  const [w, h] = [16, 4];
  const a = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
  if (!a) return false;
  for (let i = 0; i < w * h; i += 3) a.fillRect(i % w, Math.floor(i / w), 1, 1);
  const { data } = a.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) if (Math.abs(data[4 * i + 3] - (i % 3 ? 0 : 255)) > 8) return false;
  return true;
}

/** Mixes one sign into a picture, its box's corner at (x, y), in `ink`, `strength` of it, and only what lies in `part`. */
export function mixIn({ px, w: across, h: down }: Pixels, mask: Mask, sign: number, x: number, y: number, ink: number, strength: number, part: Part) {
  const { on, w, h, wide } = mask;
  const [left, right] = [Math.max(x, part.left, 0), Math.min(x + w, part.right, across)];
  const [top, foot] = [Math.max(y, part.top, 0), Math.min(y + h, part.foot, down)];
  const share = Math.round(strength * 256);
  // Two of the four bytes at a time, with room above each for what multiplying carries over.
  const [even, odd] = [ink & 0xff00ff, (ink >>> 8) & 0xff00ff];
  for (let r = top; r < foot; r++) {
    let from = (r - y) * wide + sign * w + left - x;
    let to = r * across + left;
    for (const end = r * across + right; to < end; to++, from++) {
      const much = on[from];
      if (!much) continue;
      const a = ((much + (much >> 7)) * share + 128) >> 8; // of 256
      const was = px[to];
      const keep = 256 - a;
      px[to] =
        ((((was & 0xff00ff) * keep + even * a + 0x800080) >>> 8) & 0xff00ff) |
        (((((was >>> 8) & 0xff00ff) * keep + odd * a + 0x800080) >>> 8 & 0xff00ff) << 8);
    }
  }
}
