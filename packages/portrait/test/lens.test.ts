import { describe, expect, it } from "vitest";
import { parseGrid } from "../src/layout.js";
import { lensOf, MOST, SIZES, sizesOf, SOFTEST } from "../src/lens.js";
import { turnModel } from "../src/model.js";
import { pose, TILT, TURN } from "../src/turn.js";
import { bustGrid, bustShape } from "./fixtures/bust.js";

const g = parseGrid(bustGrid);
const [R, C] = [g.rows, g.cols];
const shape = { ...bustShape, from: 170, lens: 1.8 };
const m = turnModel(g, shape);
const lens = lensOf(shape)!;
const cells = () => new Float32Array(R * C);
/** The pose, how near each of its letters is, and how deep in a hollow. */
const at = (yaw: number, pitch: number) => {
  const [depth, hollow] = [cells(), cells()];
  return { s: pose(m, yaw, pitch, cells(), depth, hollow), depth, hollow };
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

describe("a hollow", () => {
  // A plain face, 41 columns by 31 rows, a dome in depth, with a nose down its middle, `high` in front of it, that ends at row 18.
  const [rows, cols, nose] = [31, 41, 18];
  const sign = (x: number) => Math.round(Math.max(0, Math.min(35, x))).toString(36);
  const face = (high: number, dark: (r: number, c: number) => boolean = () => false) => {
    const line = (r: number, of: (c: number) => string) => Array.from({ length: cols }, (_, c) => of(c)).join("");
    const inside = (r: number, c: number) => ((c - 20) / 19) ** 2 + ((r - 15) / 15) ** 2 <= 1;
    const dome = (r: number, c: number) => 22 - 14 * (((c - 20) / 19) ** 2 + ((r - 15) / 15) ** 2);
    const bridge = (r: number, c: number) => (r >= 9 && r <= nose && Math.abs(c - 20) <= 3 ? high : 0);
    const all = [...Array(rows).keys()];
    const depth = all.map((r) => line(r, (c) => (inside(r, c) ? sign(dome(r, c) + bridge(r, c)) : "."))).join("\n");
    const grid = all.map((r) => line(r, (c) => (inside(r, c) ? (dark(r, c) ? "x" : "6") : "."))).join("\n");
    const model = turnModel(parseGrid(grid), { depth, back: 0, front: 35, col: 20, row: 15, from: 120, lens: 1.8 });
    const [depths, hollow] = [new Float32Array(rows * cols), new Float32Array(rows * cols)];
    pose(model, 0, 0, new Float32Array(rows * cols), depths, hollow);
    return (r: number, c: number) => depths[r * cols + c] - hollow[r * cols + c];
  };
  const under = (r: number, c: number) => r === nose + 2 && Math.abs(c - 20) <= 3;

  it("is where the face near a letter stands in front of it: under the nose and beside it, letters count as farther back", () => {
    const [plain, nosed] = [face(0), face(5)];
    for (const [r, c] of [[nose + 2, 20], [14, 15], [14, 25]]) expect(nosed(r, c), `row ${r}, column ${c}`).toBeLessThan(plain(r, c) - 0.5);
    // What stands out is no hollow, and a plain cheek away from it is as it was.
    expect(nosed(13, 20)).toBeGreaterThan(plain(13, 20) + 3);
    expect(Math.abs(nosed(15, 6) - plain(15, 6))).toBeLessThan(0.05);
  });

  it("is deeper in shadow; a dark letter that nothing overhangs, as an eyebrow, is none", () => {
    const [lit, shaded] = [face(2), face(2, under)];
    expect(shaded(nose + 2, 20)).toBeLessThan(lit(nose + 2, 20) - 0.5);
    const brow = face(0, (r, c) => r === 14 && c >= 16 && c <= 24);
    expect(Math.abs(brow(14, 20) - face(0)(14, 20))).toBeLessThan(0.3);
  });

  it("is alike on both sides of a face that is, and never so deep as the head's back", () => {
    const at = face(5, under);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 20; c++) {
        expect(at(r, c)).toBeCloseTo(at(r, 40 - c), 4);
        if (((c - 20) / 19) ** 2 + ((r - 15) / 15) ** 2 <= 1) expect(at(r, c)).toBeGreaterThanOrEqual(0);
      }
  });

  it("goes with the face as it turns", () => {
    expect(Math.max(...m.head.inset!)).toBeGreaterThan(1);
    const mean = ({ s, hollow }: ReturnType<typeof at>) => {
      const list = [...s.keys()].filter((i) => s[i] >= 0 && isHead(i));
      return list.reduce((sum, i) => sum + hollow[i], 0) / list.length;
    };
    const front = mean(at(0, 0));
    expect(front).toBeGreaterThan(0.2);
    for (const [yaw, pitch] of poses) expect(Math.abs(mean(at(yaw, pitch)) / front - 1), `${yaw}, ${pitch}`).toBeLessThan(0.35);
    // The body has none, and what comes round from behind has none.
    const { hollow } = at(TURN, 0);
    for (let i = (R - 3) * C; i < R * C; i++) expect(hollow[i]).toBe(0);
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

  it("draws a letter in a hollow smaller and, for that, stronger, and as sharp as the face it is in", () => {
    const range = shape.front - shape.back;
    const [plain, hollow] = [lens(shape.back + 0.6 * range), lens(shape.back + 0.6 * range, 0.3 * range)];
    expect(hollow.soft).toBe(0);
    expect(hollow.size).toBeLessThan(plain.size * 0.88);
    expect(hollow.ink).toBeGreaterThan(plain.ink);
    // Nearly as dark as a whole, and no darker.
    const tone = (hollow.ink * hollow.size ** 2) / (plain.ink * plain.size ** 2);
    expect(tone).toBeGreaterThan(0.85);
    expect(tone).toBeLessThanOrEqual(1);
  });

  it("is none unless the shape asks for one", () => {
    expect(lensOf(undefined)).toBeNull();
    expect(lensOf(bustShape)).toBeNull();
    expect(lensOf({ ...shape, lens: 0 })).toBeNull();
    expect(lensOf({ ...shape, lens: Number.NaN })).toBeNull();
  });
});

describe("the sizes letters come in", () => {
  const sizes = sizesOf(lens, shape);

  it("are as many as asked for, up to the largest, and close enough for no eye to see the step", () => {
    expect(sizes.each).toHaveLength(SIZES);
    expect(sizes.each[SIZES - 1]).toBeCloseTo(MOST, 6);
    for (let depth = shape.back - 10; depth < shape.front; depth++) {
      const { size } = lens(depth);
      expect(Math.abs(sizes.each[sizes.of(size)] - size), `at ${depth}`).toBeLessThan(0.02);
    }
  });

  it("take a size beyond them for the nearest", () => {
    expect(sizes.of(0)).toBe(0);
    expect(sizes.of(9)).toBe(SIZES - 1);
  });
});
