// Where everything on the map is, worked out when the site is built: five columns, each thing on a row of its own, and a
// curve for each line. The columns are shares of the board's width and the rows are fixed, so the lines meet the chips
// at any width without a script.
import { SITE, chain, groups, lines, system, type Id } from "./system.js";

export const ROW = 36;
/** The board is this many units across, whatever it measures on the screen. */
export const ACROSS = 1000;
export const COLUMN = 160;
const GAP = (ACROSS - 5 * COLUMN) / 4;
/** How far a line between two things in one column swings out of it. */
const SWING = GAP * 0.7;

const base = import.meta.env.BASE_URL;
const parts = (level: string) => system.filter((x) => x.level === level).map((x) => ({ id: x.part as Id, name: x.name, href: `${base}${x.part}/`, about: x.about }));

export const columns = [
  {
    name: "tokens",
    kind: "Tokens",
    things: groups.map((g) => ({ id: g.id as Id, name: g.name, href: `${base}tokens/#${g.id}`, about: lines.some(([from]) => from === g.id) ? `The tokens for ${g.name}, and every part that uses them.` : `The tokens for ${g.name}. The page uses them, not one part.` })),
  },
  { name: "atoms", kind: "Atom", things: parts("atoms") },
  { name: "molecules", kind: "Molecule", things: parts("molecules") },
  { name: "organisms", kind: "Organism", things: parts("organisms") },
  {
    name: "live site",
    kind: "Site",
    things: [{ id: SITE as Id, name: "the portfolio", href: "https://tasos.outboxed.net/", about: "Tasos's portfolio: what is lit here is what it is built from." }],
  },
];

export const HEIGHT = ROW * Math.max(...columns.map((c) => c.things.length));

/** Each thing's column and the middle of its row; a short column stands in the middle of the board. */
const at = new Map<Id, { column: number; y: number }>();
columns.forEach(({ things }, column) => {
  const top = (HEIGHT - things.length * ROW) / 2;
  things.forEach(({ id }, row) => at.set(id, { column, y: top + (row + 0.5) * ROW }));
});

const left = (column: number) => column * (COLUMN + GAP);

/** What each thing lights when it is chosen, turned round: for each thing and line, all that light it. */
const chosen = [...at.keys()].map((id) => ({ id, ...chain(id) }));
export const litBy = (id: Id) => chosen.filter((c) => c.lit.includes(id)).map((c) => c.id);

export const curves = lines.map((line) => {
  const [from, to] = line.map((id) => at.get(id)!);
  const inside = from.column === to.column;
  const x1 = inside ? left(from.column) : left(from.column) + COLUMN;
  const x2 = left(to.column);
  const [c1, c2] = inside ? [x1 - SWING, x2 - SWING] : [x1 + GAP / 2, x2 - GAP / 2];
  return {
    line: line.join(">"),
    d: `M${x1} ${from.y}C${c1} ${from.y} ${c2} ${to.y} ${x2} ${to.y}`,
    litBy: chosen.filter((c) => c.lines.includes(line)).map((c) => c.id),
  };
});

/**
 * The rules that light a chain: a thing pointed at lights all that name it in `data-in`. The keyboard's place lights its
 * own until something is pointed at.
 */
export const lighting = [...at.keys()]
  .map((id) => {
    const on = [`.map:has([data-id="${id}"]:hover)`, `.map:not(:has([data-id]:hover)):has([data-id="${id}"]:focus-visible)`];
    return `${on.map((x) => `${x} [data-in~="${id}"]`).join()}{--lit:var(--color-action);--shown:1}${on.map((x) => `${x} [data-about="${id}"]`).join()}{display:block}`;
  })
  .join("");
