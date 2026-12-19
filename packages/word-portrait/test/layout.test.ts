import { describe, expect, test } from "vitest";
import { colourSet, layout, parseGrid } from "../src/layout.js";
import golden from "./fixtures/golden.json" with { type: "json" };
import { ringGrid, ringWords } from "./fixtures/ring.js";

describe("layout", () => {
  // golden.json was recorded from the portfolio's engine, before the move, on the same grid and words.
  test("lays out the same letters as the portfolio's engine", () => {
    expect(layout(ringGrid, ringWords)).toEqual(golden);
  });

  test("reads the ring as 24 rows of 40 cells", () => {
    const g = parseGrid(ringGrid);
    expect(g.rows).toBe(24);
    expect(g.cols).toBe(40);
  });

  test("keeps colour in the mid-tones", () => {
    expect(colourSet(0.3, 2)).toBe(2);
    expect(colourSet(0.6, 2)).toBe(3);
    expect(colourSet(0.95, 2)).toBe(0);
    expect(colourSet(0.3, 0)).toBe(0);
  });

  test("refuses an empty word list", () => {
    expect(() => layout(ringGrid, [])).toThrow(/at least one word/);
  });

  test("refuses a ragged grid", () => {
    expect(() => parseGrid("ab\nabc")).toThrow(/same length/);
  });
});
