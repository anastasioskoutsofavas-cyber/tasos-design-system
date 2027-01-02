import { tokens } from "@tasos/tokens";

/** A card's size: how many columns wide, and how many half squares high (2 is a square card's height). */
export type CardSize = readonly [columns: 1 | 2, halves: 2 | 3 | 4];

/** Where a card lies: its first column and its first half row, counted from nought, and its size. */
export type CardPlace = { column: number; row: number; width: number; height: number };

/** How many cards further on may step in where the next one doesn't fit. */
const AHEAD = 6;
/** A card's least and greatest height, in half squares. */
const SHORTEST = 2;
const TALLEST = 4;
/** What half a square more costs a card that asks for a size, and half a square less. */
const MORE = 10;
const LESS = 30;
/** And a card that asks for none: the first of them least, each one after it a little more. */
const PLAIN = 10;
const LATER = 3;
/** For a card that stands the other way to fit: as large, but not the way it asked. */
const TURNED = 20;
/** For a card that asks for more than a square and becomes one, and for one of the largest that gives some of its size. */
const SQUARED = 150;
const TOPPED = 300;
/** For laying a card before one of the largest that came earlier. */
const PASSED = 8;
/** With few cards, what makes them a row of boxes: all of one size, all side by side, one more as large as the largest, or the right half a mirror of the left. */
const ALIKE = 300;
const LEVEL = 300;
const TIED = 70;
const MIRRORED = 100;
/** A table this cheap has its cards near their sizes and their order: none better is looked for. */
const ENOUGH = 40;
/**
 * How many cards are laid in all the tables tried, and in one before the next: always the same ones, so the same cards
 * always lie the same way. More of them cost a slow phone time at each press, for tables hardly nearer to their sizes.
 */
const WORK = 12_000;
const DEPTH = 3;
/** Fewer cards than this are few on every width. */
const FEW = 8;

/** The cards as they ask to be, and how much each matters: the larger it asks to be the more, then the earlier it comes. */
type Cards = {
  wide: readonly number[];
  high: readonly number[];
  /** The cards by how much they matter, and how many of them ask for a size. */
  order: readonly number[];
  asking: number;
  columns: number;
  /** So few that they hardly fill two rows of squares: they may grow more freely, and mustn't look like a row of boxes. */
  few: boolean;
  /** How many columns wide one may grow: two, unless so few are left that two don't fill a row. */
  widest: number;
};

/** Sizes that fill a table of so many half rows exactly, and what they cost. */
type Plan = { width: number[]; height: number[]; rows: number; cost: number; chance: () => number };

/** The best table so far: each card's column and row, its width and height, four numbers a card, and what it costs. */
type Best = { cost: number; at: Int16Array };

/**
 * Lays cards of different sizes into columns as one full table, however many there are: no gap between them, none at the
 * end of a row, and a straight foot. A card's size says how much it matters, so what a table lacks to be full goes to the
 * cards that matter most among the ones it has: those that ask for a size, then the first of the others. None ends up
 * larger than one that matters more. Where the sizes asked for can't close a table, a card that matters less may give
 * half a square or stand the other way; far down a long table a card that asks for no size is a square. Few cards grow
 * until they fill the width, and stand at different heights. They stay near their order: each goes to the lowest free
 * stretch, the leftmost of them, and where the next doesn't fit, one soon after it steps in.
 */
export function masonry(sizes: readonly (CardSize | undefined)[], columns: number): CardPlace[] {
  const n = sizes.length;
  if (!n) return [];
  const wide = sizes.map((size) => Math.min(size?.[0] ?? 1, columns));
  const high = sizes.map((size) => size?.[1] ?? SHORTEST);
  const order = sizes.map((_, i) => i).sort((a, b) => wide[b]! * high[b]! - wide[a]! * high[a]! || Number(!sizes[a]) - Number(!sizes[b]) || a - b);
  const widest = n * 2 < columns ? columns : n <= columns && columns > 4 ? 3 : 2;
  const cards: Cards = { wide, high, order, asking: sizes.filter(Boolean).length, columns, few: n < Math.max(columns * 2, FEW), widest };
  const best: Best = { cost: Infinity, at: new Int16Array(n * 4) };
  // Where none is full yet, it looks on for longer.
  for (let seed = 0, work = WORK; best.cost > ENOUGH && work > (best.cost === Infinity ? -3 * WORK : 0); seed++) {
    const sized = plan(cards, seed);
    work -= 2 + (sized && sized.cost < best.cost ? lay(cards, sized, best) : n / 4);
  }
  if (best.cost === Infinity) inRows(n, columns, best.at);
  return sizes.map((_, i) => ({ column: best.at[i * 4]!, row: best.at[i * 4 + 1]!, width: best.at[i * 4 + 2]!, height: best.at[i * 4 + 3]! }));
}

/** Gives the cards sizes that fill a table exactly, near the ones they ask for; none where this seed's chance finds no such sizes. */
function plan({ wide, high, order, asking, columns, few, widest }: Cards, seed: number): Plan | undefined {
  // A chance that is the same each time: a page drawn on a server and again in the browser lays its cards alike.
  let s = Math.imul(seed + 1, 0x9e3779b1);
  const chance = () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 2 ** 32;
  chance();
  const n = order.length;
  const width = [...wide];
  const height = [...high];
  const area = (i: number) => width[i]! * height[i]!;
  // Every other time a card that asks for a size, but never the first, may give some of it, or stand the other way; it stays
  // as large as the next. In a long table none of the largest does.
  const largest = area(order[0]!);
  const give = seed % 2 ? chance() * (few ? 0.6 : 0.3) : 0;
  for (let r = asking - 1; r > 0; r--) {
    if (chance() >= give) continue;
    const i = order[r]!;
    const [w, h] = [width[i]!, height[i]!];
    if (w * h === largest && !few) break;
    const turn = few && columns > 2 && w * h === 4 && chance() < 0.5;
    const [to, up] = turn ? [3 - w, 6 - h] : [w, few && chance() < 0.3 ? SHORTEST : h - 1];
    if (up < SHORTEST || (r + 1 < n && to * up < area(order[r + 1]!))) continue;
    [width[i], height[i]] = [to, up];
  }
  let covered = 0;
  for (let i = 0; i < n; i++) covered += area(i);
  // How many half rows the table will have. A long one has whole rows, so that its squares close it; a short one may be higher.
  let rows = Math.max(SHORTEST, Math.ceil(covered / columns));
  if (few) rows += Math.floor(chance() * 3);
  else if (rows % 2 && chance() > 0.1) rows++;
  // What it lacks goes to the cards that matter most.
  let lack = rows * columns - covered;
  for (let tries = 0; lack > 0 && tries < 60; tries++) {
    // In a long table a card that asks for no size grows to two squares or not at all, so the last that asks is as large first.
    const plain = asking < n && (!asking || ((few || area(order[asking - 1]!) >= 4) && chance() < (few ? 0.4 : 0.7)));
    const r = plain ? asking + Math.floor((few ? chance() : 1) * chance() * Math.min(n - asking, columns)) : Math.floor(chance() * asking);
    const i = order[r]!;
    const [w, h] = [width[i]!, height[i]!];
    const way = chance();
    const [to, up] = way < 0.45 ? [w + 1, h] : way < 0.6 && w === 1 && h === TALLEST ? [2, 3] : plain && !few ? [w, h] : [w, way < 0.8 ? h + 1 : TALLEST];
    const more = to * up - w * h;
    if (more <= 0 || more > lack || to > Math.min(widest, columns) || up > TALLEST) continue;
    if (r > 0 && to * up > area(order[r - 1]!)) continue;
    [width[i], height[i]] = [to, up];
    lack -= more;
  }
  if (lack) return;
  // What the sizes cost: more than asked a little; less the more the card matters, and most for one that asks for as much as the first.
  let cost = 0;
  order.forEach((i, r) => {
    const asked = wide[i]! * high[i]!;
    const more = area(i) - asked;
    if (r >= asking) cost += more * (PLAIN + LATER * (r - asking));
    else if (more < 0) cost += LESS * -more * (1 + (asking - r) / asking) + (asked === largest ? TOPPED : 0) + (area(i) <= SHORTEST ? SQUARED : 0);
    else cost += MORE * more + (width[i]! < wide[i]! || height[i]! < high[i]! ? TURNED : 0);
  });
  return { width, height, rows, cost, chance };
}

/** Lays the cards of a plan, stepping back where one doesn't fit, and keeps the table if it's the best so far. Returns how many it laid. */
function lay(cards: Cards, { width, height, rows, cost, chance }: Plan, best: Best): number {
  const { wide, high, order, columns } = cards;
  const n = order.length;
  const largest = wide[order[0]!]! * high[order[0]!]!;
  const foot = Array<number>(columns).fill(0);
  const at = new Int16Array(n * 4);
  const done = Array<boolean>(n).fill(false);
  const most = n * DEPTH;
  let laid = 0;
  // Squares can't even out a column that is half a square off: only as many may be as the cards of odd height still to come are wide.
  let uneven = rows % 2 ? columns : 0;
  let odd = 0;
  for (let i = 0; i < n; i++) if (height[i]! % 2) odd += width[i]!;
  const next = (left: number, first: number, price: number) => {
    if (!left) {
      const whole = price + looks(cards, width, height, at);
      if (whole < best.cost) [best.cost, best.at] = [whole, at.slice()];
      return;
    }
    let column = 0;
    for (let c = 1; c < columns; c++) if (foot[c]! < foot[column]!) column = c;
    const row = foot[column]!;
    let free = 1;
    while (foot[column + free] === row) free++;
    while (done[first]) first++;
    // The next card, then those soon after it, each at the price of the ones it passes; a second of the same size changes nothing.
    const fit: [card: number, price: number][] = [];
    let tried = 0;
    for (let i = first, seen = 0; i < n && seen <= AHEAD; i++) {
      if (done[i]) continue;
      seen++;
      const under = rows - row - height[i]!;
      const size = 1 << (width[i]! * 3 + height[i]! - SHORTEST);
      // Under it there is room for another card, or for none.
      if (width[i]! <= free && (under === 0 || under >= SHORTEST) && !(tried & size)) fit.push([i, price]);
      tried |= size;
      price += wide[i]! * high[i]! === largest ? PASSED : 1;
    }
    // Now and then the one after it goes first, so that two tables of the same sizes aren't the same.
    if (fit.length > 1 && left < n && chance() < 0.15) fit.push(fit.shift()!);
    for (const [i, price] of fit) {
      if (price >= best.cost || laid >= most) return;
      const [w, h] = [width[i]!, height[i]!];
      laid++;
      done[i] = true;
      at.set([column, row, w, h], i * 4);
      for (let c = column; c < column + w; c++) foot[c] = row + h;
      const evens = h % 2 ? ((rows - row) % 2 ? w : -w) : 0;
      uneven -= evens;
      if (h % 2) odd -= w;
      if (uneven <= odd) next(left - 1, first, price);
      if (h % 2) odd += w;
      uneven += evens;
      for (let c = column; c < column + w; c++) foot[c] = row;
      done[i] = false;
    }
  };
  next(n, 0, cost);
  return laid;
}

/** What a table of few cards costs for looking like a row of boxes, and not like cards that differ. */
function looks({ order, asking, columns, few }: Cards, width: readonly number[], height: readonly number[], at: Int16Array): number {
  const n = order.length;
  const alike = (i: number, j: number) => width[i] === width[j] && height[i] === height[j];
  let cost = 0;
  if (n > 2 && (few || asking === n) && order.every((i) => alike(i, 0))) cost += ALIKE;
  if (!few || n < 3) return cost;
  const [first] = order;
  cost += TIED * (order.filter((i) => width[i]! * height[i]! === width[first!]! * height[first!]!).length - 1);
  if (order.every((i) => at[i * 4 + 1] === 0)) cost += n > 3 ? LEVEL : TIED;
  // The same seen from the right as from the left.
  const mirrored = (i: number) => order.some((j) => alike(i, j) && at[i * 4 + 1] === at[j * 4 + 1] && at[j * 4] === columns - at[i * 4]! - width[i]!);
  if (columns > 2 && order.every(mirrored)) cost += MIRRORED;
  return cost;
}

/** The table that always closes, where none was found near the sizes asked for: rows of squares, the first of them wider where a row has too few. */
function inRows(n: number, columns: number, at: Int16Array) {
  const rows = Math.ceil(n / columns);
  let i = 0;
  for (let r = 0; r < rows; r++) {
    const cards = Math.ceil((n - i) / (rows - r));
    const spare = columns - Math.min(cards, columns);
    for (let k = 0, column = 0; k < cards; k++, i++) {
      const width = 1 + Math.floor(spare / cards) + (k < spare % cards ? 1 : 0);
      at.set([column, r * SHORTEST, width, SHORTEST], i * 4);
      column += width;
    }
  }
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
