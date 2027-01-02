// Cards of different sizes laid into columns as one full table: no gap anywhere, none drawn over another, a straight foot,
// near the order they came in, and what matters most the largest, however many are left. What the page does with the places is tested in real browsers (test/twins/work-table.spec.ts).
import { cases } from "@tasos/cases";
import { tokens } from "@tasos/tokens";
import { describe, expect, it } from "vitest";
import { cardPlaces, masonry, type CardSize } from "../src/index.js";

const COLUMNS = tokens.cards.map((c) => c.columns);
/** How many cards: every number up to three rows of the widest table, where a table is hardest to fill, then some up to sixty-four. */
const NUMBERS = [...Array.from({ length: 24 }, (_, i) => i + 1), 27, 31, 36, 41, 47, 53, 60, 64];

/** What is wrong with a table: squares drawn twice, squares left empty above a card, and how far its foot is from straight. */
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
  return { twice, holes: foot.reduce((sum, f) => sum + f, 0) - cells.size, uneven: Math.max(...foot) - Math.min(...foot) };
}
const FULL = { twice: 0, holes: 0, uneven: 0 };

/** A made-up shelf of work: the first card the largest, a few large ones after it, and a wide one now and then. */
const some = (n: number, every = 0): (CardSize | undefined)[] =>
  Array.from({ length: n }, (_, i) => (i === 0 ? [2, 4] : i < 6 && i % 2 ? [2, 3] : every && i % every === 0 ? [2, 2] : undefined));

// Each looks for hundreds of full tables, so a busy computer needs more than the usual five seconds.
/** The same with two cards of the largest size, as a shelf has whose two best pieces matter alike. */
const two = (n: number): (CardSize | undefined)[] => some(n, 9).map((size, i) => (i === 4 ? [2, 4] : size));
const asks = (size: CardSize | undefined, columns: number) => Math.min(size?.[0] ?? 1, columns) * (size?.[1] ?? 2);
/** How large each card came out, the one that matters most first. */
function byWeight(sizes: readonly (CardSize | undefined)[], columns: number) {
  const at = masonry(sizes, columns);
  return sizes
    .map((size, i) => ({ i, size, asked: asks(size, columns), area: at[i]!.width * at[i]!.height }))
    .sort((a, b) => b.asked - a.asked || Number(!a.size) - Number(!b.size) || a.i - b.i);
}

describe("cards of different sizes, laid into columns", { timeout: 60_000 }, () => {
  it.each(COLUMNS)("fill %i columns from edge to edge down to a straight foot, whatever the number of cards", (columns) => {
    for (const n of NUMBERS) for (const every of [0, 9]) expect({ n, every, ...faults(some(n, every), columns) }).toEqual({ n, every, ...FULL });
    for (const n of NUMBERS) expect({ n, ...faults(Array<undefined>(n).fill(undefined), columns) }).toEqual({ n, ...FULL });
  });

  it.each(COLUMNS)("fill %i columns whatever sizes are asked for", (columns) => {
    const all: CardSize[] = [[1, 2], [1, 3], [1, 4], [2, 2], [2, 3], [2, 4]];
    // Chance, but the same each time.
    let n = 11;
    const chance = () => (n = (n * 48271) % 2147483647) / 2147483647;
    for (const sized of [0.2, 0.4, 1])
      for (let t = 0; t < 25; t++) {
        const sizes = Array.from({ length: 1 + Math.floor(chance() * columns * 5) }, () => (chance() < sized ? all[Math.floor(chance() * all.length)] : undefined));
        expect({ sizes, ...faults(sizes, columns) }).toEqual({ sizes, ...FULL });
      }
  });

  it.each(COLUMNS)("give what is lacking on %i columns to what matters most: no card is larger than one that matters more", (columns) => {
    for (const n of NUMBERS)
      for (const sizes of [some(n), some(n, 9), two(n)])
        byWeight(sizes, columns).forEach((card, k, all) => k && expect({ n, i: card.i, larger: card.area > all[k - 1]!.area }).toEqual({ n, i: card.i, larger: false }));
  });

  it.each(COLUMNS)("keep on %i columns every card that asks for the largest size that large", (columns) => {
    for (const n of NUMBERS)
      for (const sizes of [some(n, 9), two(n)]) {
        const [first] = byWeight(sizes, columns);
        for (const card of byWeight(sizes, columns)) if (card.asked === first!.asked) expect({ n, i: card.i, kept: card.area >= card.asked }).toEqual({ n, i: card.i, kept: true });
      }
  });

  it.each(COLUMNS)("keep the later cards of a long table squares on %i columns, where they ask for no size", (columns) => {
    for (const n of NUMBERS.filter((n) => n >= columns * 3)) {
      const sizes = some(n, 9);
      const plain = masonry(sizes, columns).filter((_, i) => !sizes[i]);
      for (const p of plain.slice(columns)) expect({ n, width: p.width, height: p.height }).toEqual({ n, width: 1, height: 2 });
    }
  });

  it("keep a card that asks for more than a square larger than one, on every width", () => {
    for (const columns of COLUMNS)
      for (const n of NUMBERS.filter((n) => n > 5)) masonry(some(n, 9), columns).forEach((p, i) => some(n, 9)[i] && expect({ n, i, larger: p.width * p.height > 2 }).toEqual({ n, i, larger: true }));
  });

  it("stand at different heights and in different sizes when only a few are left, and not in a row of boxes", () => {
    const left: (CardSize | undefined)[][] = [
      Array<undefined>(5).fill(undefined),
      [[2, 4], [2, 2], [1, 3], undefined, undefined],
      [[2, 3], [1, 3], [1, 3], [2, 2]],
      Array<CardSize>(5).fill([2, 2]),
      [[1, 4], [2, 4], undefined],
      [[2, 4], [2, 3], [1, 4], [2, 4], [1, 3], [2, 2]],
    ];
    for (const sizes of left)
      for (const columns of COLUMNS.filter((n) => n > 2)) {
        const at = masonry(sizes, columns);
        const mirror = at.every((p) => at.some((q) => q.row === p.row && q.width === p.width && q.height === p.height && q.column === columns - p.column - p.width));
        expect({ sizes, columns, mirror, rows: new Set(at.map((p) => p.row)).size > 1, kinds: new Set(at.map((p) => `${p.width}x${p.height}`)).size > 1 }).toEqual({ sizes, columns, mirror: false, rows: true, kinds: true });
      }
  });

  it("differ on a phone too, where all ask for the same size", () => {
    expect(new Set(masonry(Array<CardSize>(5).fill([2, 2]), 2).map((p) => `${p.width}x${p.height}`)).size).toBeGreaterThan(1);
  });

  it("are none where there is nothing to show", () => {
    for (const columns of COLUMNS) expect(masonry([], columns)).toEqual([]);
  });

  it("make two cards, or one, as wide as the table", () => {
    for (const columns of COLUMNS) {
      expect(masonry([[2, 4]], columns)).toEqual([{ column: 0, row: 0, width: columns, height: expect.any(Number) }]);
      expect({ columns, ...faults([[2, 4], undefined], columns) }).toEqual({ columns, ...FULL });
    }
  });

  it("fill every width with the cards of its own example", () => {
    const shown = cases["work-table"].find((c) => c.name === "cards")!.props!.items as unknown as { size?: CardSize }[];
    for (const columns of COLUMNS) expect({ columns, ...faults(shown.map((p) => p.size), columns) }).toEqual({ columns, ...FULL });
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
    // Half squares covered: two columns by four halves are eight, a square is two.
    const lines: Record<number, string> = { 8: "2", 6: "1.75", 4: "1.5", 3: "1.5", 2: "1.25" };
    const seen = new Set<number>();
    for (const card of cardPlaces([[2, 4], [2, 3], [1, 3], [1, 3], [2, 2], ...Array<undefined>(35).fill(undefined)]))
      for (const columns of COLUMNS) {
        const [, , high, wide] = card[`--at-${columns}`]!.split(" / ").map((part) => Number(part.replace("span ", "")));
        seen.add(high! * wide!);
        expect({ covers: high! * wide!, lines: card[`--lines-${columns}`] }).toEqual({ covers: high! * wide!, lines: lines[high! * wide!] });
      }
    expect([...seen].sort()).toEqual([2, 3, 4, 6, 8]);
  });
});
