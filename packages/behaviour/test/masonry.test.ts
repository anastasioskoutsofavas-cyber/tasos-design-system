// Cards of different sizes laid into columns: no gap between them, none drawn over another, a straight foot, and near
// the order they came in. What the page does with the places is tested in real browsers (test/twins/work-table.spec.ts).
import { cases } from "@tasos/cases";
import { tokens } from "@tasos/tokens";
import { describe, expect, it } from "vitest";
import { cardPlaces, masonry, type CardSize } from "../src/index.js";

const COLUMNS = tokens.cards.map((c) => c.columns);

/** What is wrong with a grid: squares drawn twice, squares left empty above a card, and how far its foot is from straight. */
function faults(sizes: readonly (CardSize | undefined)[], columns: number) {
  const cells = new Set<string>();
  const foot = Array<number>(columns).fill(0);
  let twice = 0;
  for (const p of masonry(sizes, columns)) {
    expect(p.column + p.width).toBeLessThanOrEqual(columns);
    for (let c = p.column; c < p.column + p.width; c++) {
      for (let r = p.row; r < p.row + p.height; r++) {
        if (cells.has(`${c},${r}`)) twice++;
        cells.add(`${c},${r}`);
      }
      foot[c] = Math.max(foot[c]!, p.row + p.height);
    }
  }
  const holes = foot.reduce((sum, f) => sum + f, 0) - cells.size;
  return { twice, holes, uneven: Math.max(...foot) - Math.min(...foot) };
}

/** A made-up shelf of work: the first card the largest, a few large ones after it, and a wide one now and then. */
const some = (n: number, every = 0): (CardSize | undefined)[] =>
  Array.from({ length: n }, (_, i) => (i === 0 ? [2, 4] : i < 6 && i % 2 ? [2, 3] : every && i % every === 0 ? [2, 2] : undefined));

describe("cards of different sizes, laid into columns", () => {
  it.each(COLUMNS)("leaves no gap and lays nothing twice on %i columns, whatever the number of cards", (columns) => {
    for (let n = 1; n <= 64; n++) for (const every of [0, 9]) expect({ n, ...faults(some(n, every), columns) }).toMatchObject({ n, twice: 0, holes: 0 });
  });

  it.each(COLUMNS)("ends straight on %i columns once there are three rows of cards or more", (columns) => {
    for (let n = columns * 3; n <= 64; n++) expect({ n, uneven: faults(some(n, 9), columns).uneven }).toEqual({ n, uneven: 0 });
  });

  it.each(COLUMNS)("ends straight on %i columns whatever sizes are asked for, once the cards reach every column twice", (columns) => {
    const all: CardSize[] = [[1, 2], [1, 3], [1, 4], [2, 2], [2, 3], [2, 4]];
    // Chance, but the same each time.
    let n = 11;
    const chance = () => (n = (n * 48271) % 2147483647) / 2147483647;
    for (const sized of [0.2, 0.4, 1])
      for (let t = 0; t < 40; t++) {
        const sizes = Array.from({ length: columns * 2 + Math.floor(chance() * 30) }, () => (chance() < sized ? all[Math.floor(chance() * all.length)] : undefined));
        expect({ sizes, ...faults(sizes, columns) }).toMatchObject({ sizes, twice: 0, holes: 0, uneven: 0 });
      }
  });

  it("ends straight with the cards of its own example, at every width", () => {
    const shown = cases["work-table"].find((c) => c.name === "cards")!.props!.items as unknown as { size?: CardSize }[];
    for (const columns of COLUMNS) expect({ columns, ...faults(shown.map((p) => p.size), columns) }).toMatchObject({ columns, holes: 0, uneven: 0 });
  });

  it("gives the first card the first corner, at the size it asks for", () => {
    for (const columns of COLUMNS) expect(masonry(some(60), columns)[0]).toEqual({ column: 0, row: 0, width: 2, height: 4 });
  });

  it("keeps the cards near their order", () => {
    for (const columns of COLUMNS) {
      const seen = masonry(some(60, 9), columns)
        .map((p, i) => ({ i, at: p.row * 100 + p.column }))
        .sort((a, b) => a.at - b.at);
      seen.forEach(({ i }, place) => expect(Math.abs(i - place)).toBeLessThanOrEqual(12));
    }
  });

  it("lays the same cards out the same way every time", () => {
    expect(masonry(some(47, 9), 7)).toEqual(masonry(some(47, 9), 7));
  });

  it("lays out no cards at all", () => {
    expect(masonry([], 4)).toEqual([]);
    expect(cardPlaces([])).toEqual([]);
  });
});

describe("what a card is told of its place", () => {
  it("has a place for each number of columns the tokens give, and the height of its letters there", () => {
    const [first] = cardPlaces(some(20));
    expect(Object.keys(first!)).toEqual(COLUMNS.flatMap((n) => [`--at-${n}`, `--lines-${n}`]));
    // Two columns by four halves, in the first corner: four squares, so its letters are two lines high.
    expect(first).toMatchObject({ "--at-7": "1 / 1 / span 4 / span 2", "--lines-7": "2" });
  });

  it("steps the letters down in quarters of a line, by the squares the card covers", () => {
    const lines = (size: CardSize) => cardPlaces([size, undefined, undefined, undefined, undefined, undefined, undefined])[0]!["--lines-2"];
    expect([lines([2, 4]), lines([2, 3]), lines([2, 2])]).toEqual(["2", "1.75", "1.5"]);
    const one = cardPlaces(Array<undefined>(8).fill(undefined)).map((p) => p["--lines-4"]);
    expect(new Set(one)).toEqual(new Set(["1.25"]));
  });
});
