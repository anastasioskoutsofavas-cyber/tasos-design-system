import { describe, expect, it } from "vitest";
import { parseGrid } from "../src/layout.js";
import { lensOf, MOST, SOFTEST } from "../src/lens.js";
import { turnModel } from "../src/model.js";
import { pose, TILT, TURN } from "../src/turn.js";
import { bustGrid, bustShape } from "./fixtures/bust.js";

const g = parseGrid(bustGrid);
const [R, C] = [g.rows, g.cols];
const shape = { ...bustShape, from: 170, lens: 1.8 };
const m = turnModel(g, shape);
const lens = lensOf(shape)!;
const cells = () => new Float32Array(R * C);
/** The pose, and how near each of its letters is. */
const at = (yaw: number, pitch: number) => {
  const depth = cells();
  return { s: pose(m, yaw, pitch, cells(), depth), depth };
};
const poses: [number, number][] = [[0, 0], [TURN, 0], [-TURN, 0], [0, TILT], [0, -TILT], [TURN, TILT], [-0.5 * TURN, -0.4 * TILT]];
const isHead = (i: number) => bustShape.depth.replace(/\s/g, "")[i] !== ".";

describe("how near each letter is", () => {
  it("is the head's own depth facing front, and the body's behind it", () => {
    const { s, depth } = at(0, 0);
    const own = new Map(Array.from(m.head.col, (c, v) => [m.head.row[v] * C + c, m.head.cover[v] ? m.head.z[v] : null]));
    let [head, body] = [0, 0];
    for (let i = 0; i < s.length; i++) {
      if (s[i] < 0) continue;
      if (isHead(i)) {
        expect(depth[i], `letter ${i}`).toBeCloseTo(own.get(i)!, 4);
        head++;
      } else {
        expect(depth[i], `letter ${i}`).toBeLessThan(shape.back + 0.2 * (shape.front - shape.back));
        body++;
      }
    }
    expect(Math.min(head, body)).toBeGreaterThan(100);
  });

  it("leaves the strengths as they are, asked for or not", () => {
    for (const [yaw, pitch] of poses) expect(Array.from(at(yaw, pitch).s)).toEqual(Array.from(pose(m, yaw, pitch)));
  });

  it("follows the head round: what is nearest, the nose, goes the way the head turns", () => {
    const nearest = (yaw: number) => {
      const { s, depth } = at(yaw, 0);
      const list = [...s.keys()].filter((i) => s[i] >= 0).sort((i, j) => depth[j] - depth[i]).slice(0, 30);
      return list.reduce((sum, i) => sum + (i % C), 0) / list.length;
    };
    expect(nearest(TURN) - nearest(0)).toBeGreaterThan(1);
    expect(nearest(-TURN) - nearest(0)).toBeLessThan(-1);
  });

  it("leaves rest without a jump, and says how near every letter is that it draws", () => {
    const front = at(0, 0);
    const off = at(TURN / 1500, TILT / 1500);
    for (let i = 0; i < front.s.length; i++) if (front.s[i] >= 0 && off.s[i] >= 0 && isHead(i) && isHead(i - 1) && isHead(i + 1) && isHead(i - C) && isHead(i + C)) expect(Math.abs(front.depth[i] - off.depth[i]), `letter ${i}`).toBeLessThan(0.3);
    for (const [yaw, pitch] of poses) {
      const { s, depth } = at(yaw, pitch);
      for (let i = 0; i < s.length; i++) if (s[i] >= 0) expect(Number.isFinite(depth[i]) && depth[i] <= shape.front + 20, `${yaw}, ${pitch}: letter ${i} at ${depth[i]}`).toBe(true);
    }
  });

  it("keeps the body where it is, whatever the head does", () => {
    const still = at(0, 0).depth;
    for (const [yaw, pitch] of poses) {
      const { depth } = at(yaw, pitch);
      for (let i = (R - 3) * C; i < R * C; i++) if (m.inFace[i]) expect(depth[i]).toBe(still[i]);
    }
  });
});

describe("the lens", () => {
  const all = Array.from({ length: 90 }, (_, k) => k - 30);

  it("makes a letter larger the nearer it is, up to where it would touch the next", () => {
    const sizes = all.map((d) => lens(d).size);
    sizes.forEach((size, k) => k && expect(size).toBeGreaterThanOrEqual(sizes[k - 1]));
    expect(Math.max(...sizes)).toBe(MOST);
    // A capital is half its line's height wide, in a cell .62 of it: larger than this and two would touch.
    expect(MOST).toBeLessThanOrEqual(1.2);
    expect(lens(shape.back).size).toBeLessThan(0.85);
    expect(Math.min(...sizes)).toBeGreaterThan(0.4);
  });

  it("is the camera's own perspective at 1: two letters are as large, one to the other, as it saw them", () => {
    const camera = lensOf({ ...shape, lens: 1 })!;
    const seen = (d: number) => 1 / (1 - d / shape.from);
    expect(camera(20).size / camera(0).size).toBeCloseTo(seen(20) / seen(0), 6);
  });

  it("keeps the face sharp, and lets what is behind it go soft by steps", () => {
    const range = shape.front - shape.back;
    expect(lens(shape.front).soft).toBe(0);
    expect(lens(shape.back + 0.6 * range).soft).toBe(0);
    const softs = all.map((d) => lens(d).soft);
    softs.forEach((soft, k) => {
      expect(Number.isInteger(soft)).toBe(true);
      if (k) expect(soft).toBeLessThanOrEqual(softs[k - 1]);
    });
    expect(softs[0]).toBe(SOFTEST);
  });

  it("gives what is near more ink, and what is far less than its size takes from it", () => {
    expect(lens(shape.front).ink).toBeGreaterThan(1);
    const far = lens(shape.back - 10);
    expect(far.ink * far.size ** 2).toBeLessThan(lens(shape.back + 0.67 * (shape.front - shape.back)).ink * 0.95);
  });

  it("is none unless the shape asks for one", () => {
    expect(lensOf(undefined)).toBeNull();
    expect(lensOf(bustShape)).toBeNull();
    expect(lensOf({ ...shape, lens: 0 })).toBeNull();
    expect(lensOf({ ...shape, lens: Number.NaN })).toBeNull();
  });
});
