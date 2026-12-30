import { describe, expect, it } from "vitest";
import { mixIn, packed, type Mask } from "../src/ink.js";

// Two signs, three pixels wide and two high: how much ink each pixel has, of 255.
const mask: Mask = { on: Uint8Array.from([255, 128, 0, 0, 255, 0, 255, 255, 255, 255, 0, 64]), w: 3, h: 2, wide: 6 };
const WHITE = packed("#ffffff");
const picture = () => ({ px: new Uint32Array(8 * 4).fill(WHITE), w: 8, h: 4 });
const at = ({ px, w }: { px: Uint32Array; w: number }, x: number, y: number) => [...new Uint8Array(px.buffer, (y * w + x) * 4, 4)];
const all = { left: 0, top: 0, right: 8, foot: 4 };

describe("mixing a letter into a picture", () => {
  it("packs a colour as a picture's own four bytes: red, green, blue, and opaque", () => {
    expect([...new Uint8Array(Uint32Array.of(packed("#1d7374")).buffer)]).toEqual([0x1d, 0x73, 0x74, 255]);
  });

  it("at full strength leaves the ink itself where a pixel is all ink, and the paper itself where it is none", () => {
    const p = picture();
    mixIn(p, mask, 0, 2, 1, packed("#1d7374"), 1, all);
    expect(at(p, 2, 1)).toEqual([0x1d, 0x73, 0x74, 255]);
    expect(at(p, 4, 1)).toEqual([255, 255, 255, 255]);
    expect(at(p, 1, 1)).toEqual([255, 255, 255, 255]);
  });

  it("mixes by the pixel's ink and the letter's strength, as a canvas does, to a step of 255", () => {
    const p = picture();
    mixIn(p, mask, 0, 0, 0, packed("#000000"), 0.5, all);
    for (const [x, ink] of [[0, 255], [1, 128]]) expect(Math.abs(at(p, x, 0)[0] - (255 - ink * 0.5))).toBeLessThanOrEqual(1);
    mixIn(p, mask, 0, 0, 0, packed("#ffffff"), 0.25, all);
    expect(Math.abs(at(p, 0, 0)[0] - (127.5 + (255 - 127.5) * 0.25))).toBeLessThanOrEqual(1.5);
  });

  it("takes the sign asked for, and no more of it than lies in the part given, nor off the picture", () => {
    const p = picture();
    mixIn(p, mask, 1, 3, 1, packed("#000000"), 1, { left: 4, top: 1, right: 5, foot: 2 });
    const inked = [...p.px].flatMap((v, i) => (v === WHITE ? [] : [i]));
    expect(inked).toEqual([1 * 8 + 4]);
    const q = picture();
    mixIn(q, mask, 1, -1, -1, packed("#000000"), 1, all);
    mixIn(q, mask, 0, 7, 3, packed("#000000"), 1, all);
    expect([...q.px].flatMap((v, i) => (v === WHITE ? [] : [i]))).toEqual([1, 3 * 8 + 7]);
  });
});
