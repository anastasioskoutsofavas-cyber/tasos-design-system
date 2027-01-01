import { tokens } from "@tasos/tokens";

/** A card's size: how many columns wide, and how many half squares high (2 is a square card's height). */
export type CardSize = readonly [columns: 1 | 2, halves: 2 | 3 | 4];

/** Where a card lies: its first column and its first half row, counted from nought, and its size. */
export type CardPlace = { column: number; row: number; width: number; height: number };

/** How many cards further on may step in where the next one is too wide. */
const AHEAD = 6;
/** A card's least and greatest height, in half squares: a last card keeps to them wherever the grid ends straight so. */
const SHORTEST = 2;
const TALLEST = 4;
/** What each half square a foot is off the line costs an arrangement: more than all else together. */
const UNEVEN = 10_000;
/** Arrangements tried, the best kept: always the same ones, so the same cards always lie the same way. */
const TRIES = 400;

/**
 * Lays cards of different sizes into columns with no gap between them, however many there are. Each goes to the lowest
 * free stretch, the leftmost of them, and is never wider than it, so nothing is left empty beneath a card; where the
 * next card is too wide, one soon after it steps in. A card that asks for no size is a square, or half a square taller,
 * whichever lets the grid end straight; the last cards stretch to its foot. With too few cards for that, a last card gives
 * up some of the height it asked for, or stretches past the largest.
 */
export function masonry(sizes: readonly (CardSize | undefined)[], columns: number): CardPlace[] {
  let best = arrange(sizes, columns, 0, Infinity);
  for (let t = 1; t < TRIES && best.cost > 0; t++) {
    const tried = arrange(sizes, columns, t, best.cost);
    if (tried.cost < best.cost) best = tried;
  }
  // Where the order the cards came in leaves a foot that can't be straight, cards that ask for a size may step in too.
  for (let t = TRIES; t < 2 * TRIES && best.cost >= UNEVEN; t++) {
    const tried = arrange(sizes, columns, t, best.cost, true);
    if (tried.cost < best.cost) best = tried;
  }
  return best.places;
}

/** One arrangement and its price, given up as soon as it costs as much as the best so far (`most`). */
function arrange(sizes: readonly (CardSize | undefined)[], columns: number, seed: number, most: number, loose = false) {
  // A chance that is the same each time: a page drawn on a server and again in the browser lays its cards alike.
  let n = seed * 7919 + 17;
  const chance = () => (n = (n * 48271) % 2147483647) / 2147483647;
  const foot = Array<number>(columns).fill(0);
  const places: CardPlace[] = Array(sizes.length);
  const waiting = sizes.map((_, i) => i);
  const taller = 0.1 + 0.3 * chance();
  let cost = 0;
  while (waiting.length) {
    if (cost >= most) return { cost, places };
    const row = Math.min(...foot);
    const column = foot.indexOf(row);
    let free = 1;
    while (foot[column + free] === row) free++;
    const near = waiting.slice(0, AHEAD + 1);
    const fitting = near.filter((i) => (sizes[i]?.[0] ?? 1) <= free);
    const swap = row > 0 && fitting.length > 1 && (loose || !sizes[fitting[0]!]) && chance() < 0.2;
    const next = fitting[swap ? 1 : 0] ?? near[0]!;
    const [wide, height] = sizes[next] ?? [1, chance() < taller ? 3 : 2];
    const width = Math.min(wide, free);
    if (width < wide) cost += 40;
    // Stepping in where the next card can't go is the grid's price; stepping in where it could, a choice to avoid.
    cost += waiting.indexOf(next) + (next === fitting[0] || !fitting.length ? 0 : 8);
    places[next] = { column, row, width, height };
    for (let c = column; c < column + width; c++) foot[c] = row + height;
    waiting.splice(waiting.indexOf(next), 1);
  }
  const end = Math.max(0, ...foot);
  // Fewer cards than would fill a row lie as they are: stretched, one card alone would be a column of nothing.
  if (foot.some((f) => f === 0)) return { cost: cost + end, places };
  // The cards with nothing under them, all of which can end on the one line: the lowest foot, or a little above it.
  const last = places.filter((p) => foot.slice(p.column, p.column + p.width).every((f) => f === p.row + p.height));
  const fixed = foot.filter((_, c) => !last.some((p) => c >= p.column && c < p.column + p.width));
  let best = { cost: Infinity, line: end };
  for (let line = end; line > end - TALLEST && line >= SHORTEST; line--) {
    let price = fixed.reduce((sum, f) => sum + Math.abs(f - line) * UNEVEN, 0);
    for (const p of last) {
      const height = line - p.row;
      price += height < SHORTEST ? Infinity : Math.max(0, height - TALLEST) * 1000 + (sizes[places.indexOf(p)] ? Math.max(0, p.height - height) * 500 : 0);
    }
    if (price < best.cost) best = { cost: price, line };
  }
  if (best.cost < Infinity) for (const p of last) p.height = best.line - p.row;
  return { cost: cost + best.cost, places };
}

/** How many lines of text a card's letters are high, by how many squares it covers: a title's two at most, then a quarter of a line less for each smaller card. */
const lines = (squares: number) => (squares >= 4 ? 2 : squares >= 3 ? 1.75 : squares >= 1.5 ? 1.5 : 1.25);

/**
 * Where each card lies, as custom properties for its own style, for every number of columns the page can have (the
 * tokens' `cards`): `--at-7` is its grid area on seven columns, `--lines-7` how many lines its letters are high there.
 * The stylesheet picks the pair for the window's width, so a page resized lays its cards anew without a script.
 */
export function cardPlaces(sizes: readonly (CardSize | undefined)[]): Record<string, string>[] {
  const told = sizes.map((): Record<string, string> => ({}));
  for (const { columns } of tokens.cards)
    masonry(sizes, columns).forEach((p, i) => {
      told[i]![`--at-${columns}`] = `${p.row + 1} / ${p.column + 1} / span ${p.height} / span ${p.width}`;
      told[i]![`--lines-${columns}`] = String(lines((p.width * p.height) / 2));
    });
  return told;
}
