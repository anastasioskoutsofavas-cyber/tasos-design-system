// Everything the plugin draws is a list of settings: what a field should hold, what it holds now, and how to write it.
// Drawing, planning and checking all go through the same lists, so none can know of a field the others don't.
import type { Kit, Rgba } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, note, type Thing } from "./keys.ts";

/** What a field holds: a plain value, a tie to a variable or a style by its key, or a list of them (fills). */
export type Held = null | string | number | boolean | Rgba | { tie: string } | Held[];

export interface Setting {
  field: string;
  /** What a person calls it, where that isn't the field: a property has the name the kit gives it. */
  called?: string;
  want: Held;
  now: () => Held | Promise<Held>;
  set: () => void | Promise<unknown>;
  /** Why a plain value is plain. */
  why?: string;
  /** The person's to change: their value stays. */
  theirs?: boolean;
  /** Said in place of the two values, when they are too long to read. */
  says?: string;
  /** Figma changed it, not a person. */
  figmas?: boolean;
}

export interface Change {
  key: string;
  what: "make" | "change" | "by hand" | "gone";
  says: string;
}

export interface Found {
  layer: string;
  field: string;
  value: string;
  reason: string;
}

/** One pass over the kit and the file: with `write` it draws; without, it only says what it would do. */
export interface Walk {
  kit: Kit;
  write: boolean;
  tell: (text: string) => void;
  changes: Change[];
  /** Every value met, for Check: tied, plain with its reason, and those that aren't as the kit has them. */
  tied: number;
  plain: Found[];
  unexplained: Found[];
  variables: Map<string, Variable>;
  styles: Map<string, TextStyle>;
  /** Keys of the file's variables and styles, by Figma's id. */
  keys: Map<string, string>;
  /** What is on the page, by key: sections, sets, labels, examples. */
  tops: Map<string, SceneNode>;
  /** The keys of the parts' looks. */
  looks: Set<string>;
  /** The ids of the layers and properties made in this pass: what they lacked until then is nobody's doing. */
  made: Set<string>;
  /** The ids of the layers found out of their place, which was said where they belong. */
  away: Set<string>;
  /** Texts with an underline that is not their style's, whose words come from a property. */
  underlined: Set<string>;
  page: PageNode | null;
  font: (family: string, weight: number) => Face;
}

/** The font a family has for a weight: `weight` is the one it is drawn in, and `why` says it when that isn't the one asked for. */
export interface Face { font: FontName; weight: number; why?: string }

/** What Figma says of a field. Of a text with several values in it, it says only that. */
export const single = (v: unknown): Held => (typeof v === "symbol" ? "different values" : (v as Held));

/** Notes a value given to a field outside `settle`, so that it isn't taken for a person's later. */
export const learn = (thing: Thing, field: string, value: Held) => keep(thing, "last", JSON.stringify({ ...JSON.parse(note(thing, "last") || "{}"), [field]: value }));

/** What the file has and the code no longer does: said, and left for a person to delete. */
export function gone(walk: Walk, key: string, label: string) {
  walk.changes.push({ key, what: "gone", says: `${label} is no longer in the code. It stays until you delete it` });
  walk.unexplained.push({ layer: label, field: "layer", value: "there", reason: "the code no longer has it" });
}

const isTie = (v: Held): v is { tie: string } => typeof v === "object" && v !== null && "tie" in v;
const isColour = (v: Held): v is Rgba => typeof v === "object" && v !== null && "r" in v;

/** Whether two values are the same to the eye: Figma keeps numbers in 32 bits, so none comes back quite as it went. */
export function same(a: Held, b: Held): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 0.01;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (isTie(a) && isTie(b)) return a.tie === b.tie;
  if (isColour(a) && isColour(b)) return (["r", "g", "b", "a"] as const).every((c) => Math.abs(a[c] - b[c]) <= 1 / 512);
  return a === b;
}

/** A value as a person reads it: a colour as #ff0000, a tie by its variable's name. */
export function say(v: Held): string {
  if (v === null || v === "") return "nothing";
  if (Array.isArray(v)) return v.length ? v.map(say).join(" and ") : "nothing";
  if (isTie(v)) return v.tie.replace(/^(Colour light|Colour dark|Size and type|style)\//, "");
  if (isColour(v)) {
    const two = (n: number) => `0${Math.round(n * 255).toString(16)}`.slice(-2);
    return `#${two(v.r)}${two(v.g)}${two(v.b)}${v.a < 1 ? ` at ${Math.round(v.a * 100)}%` : ""}`;
  }
  return typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v);
}

const WORDS: Record<string, string> = {
  fills: "fill", strokes: "line", characters: "words", itemSpacing: "gap", cornerRadius: "corners", strokeWeight: "line's width", strokeAlign: "line's side", textStyle: "text style",
  paddingLeft: "left padding", paddingRight: "right padding", paddingTop: "top padding", paddingBottom: "bottom padding", textDecoration: "underline", visible: "visibility",
};
const wordFor = (field: string) => WORDS[field] ?? (field.includes(" ") ? field : field.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`));

/**
 * Brings a thing's fields to what the kit says. `label` names it to a person; `quiet` is for a thing just made, whose
 * making was said already.
 */
export async function settle(walk: Walk, thing: Thing, label: string, key: string, settings: Setting[], quiet = false) {
  const kept = note(thing, "last");
  const last: Record<string, Held> = kept ? JSON.parse(kept) : {};
  let learnt = false;
  for (const s of settings) {
    const now = await s.now();
    const word = s.called ?? wordFor(s.field);
    const right = same(now, s.want);
    if (isTie(s.want) || (Array.isArray(s.want) && s.want.length && s.want.every(isTie))) walk.tied += right ? 1 : 0;
    else if (s.why && right) walk.plain.push({ layer: label, field: word, value: say(s.want), reason: s.why });
    const byHand = !s.figmas && s.field in last && !same(now, last[s.field]);
    if (!right && !(s.theirs && byHand)) {
      walk.unexplained.push({ layer: label, field: word, ...(s.says ? { value: "not the code's", reason: "the code has another" } : { value: say(now), reason: `the code has ${say(s.want)}` }) });
      if (!quiet) {
        const what = s.field ? `${label}: ${word}` : label;
        const says = byHand ? `${what} was changed by hand${s.says ? "" : ` from ${say(last[s.field])} to ${say(now)}`}` : s.says ? `${what} ${s.says}` : `${what} goes from ${say(now)} to ${say(s.want)}`;
        walk.changes.push({ key, what: byHand ? "by hand" : "change", says });
      }
      if (walk.write) await s.set();
    }
    if (walk.write && !(s.theirs && byHand) && !(s.field in last && same(last[s.field], s.want))) {
      last[s.field] = s.want;
      learnt = true;
    }
  }
  if (learnt) keep(thing, "last", JSON.stringify(last));
}
