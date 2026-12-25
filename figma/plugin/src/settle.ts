// Everything the plugin draws is a list of settings: what a field should hold, what it holds now, and how to write it.
// Drawing, planning and checking all go through the same lists, so none can know of a field the others don't.
import type { Kit, Rgba, Value } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keep, note, type Thing } from "./keys.ts";

/**
 * What a field holds: a plain value, a tie to a variable or a style by its key, a gradient by its colours and the way it
 * runs, a shadow by what it is called and what it has, or a list of them (fills).
 */
export type Held = null | string | number | boolean | Rgba | { tie: string } | { gradient: Held[]; way: number[] } | { shadow: string; has: Held[] } | Held[];

export interface Setting {
  field: string;
  /** What a person calls it, where that isn't the field: a property has the name the kit gives it. */
  called?: string;
  want: Held;
  now: () => Held | Promise<Held>;
  set: () => void | Promise<unknown>;
  /** Why a plain value is plain. */
  why?: string;
  /** The values one by one, where it holds several, for Check to count and explain. */
  each?: { value: Held; why?: string }[];
  /** The person's to change: their value stays. */
  theirs?: boolean;
  /** Said in place of the two values, when they are too long to read. */
  says?: string;
  /** What else that does in the file. */
  and?: string;
  /** Figma changed it, not a person. */
  figmas?: boolean;
  /** Only written beside a value: when the code changes it, that goes without saying where something else of the thing is said. */
  aside?: boolean;
  /** What it goes with, and what all that goes with that is called: a change in the code is said once, there. */
  goes?: { key: string; label: string };
}

export interface Change {
  key: string;
  what: "make" | "change" | "by hand" | "gone";
  says: string;
  aside?: boolean;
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
  /** In a plan, looks that are to go on under another key, by that key. */
  went: Map<string, ComponentNode>;
  /** The properties a person gave every look of a part, by its key, each with a value. */
  theirs: Map<string, Record<string, string>>;
  /** In a plan, the numbers of properties that are to be called something else, by their part and that name. */
  called: Map<string, string>;
  /** The ids of the layers and properties made in this pass: what they lacked until then is nobody's doing. */
  made: Set<string>;
  /** The ids of the layers found out of their place, which was said where they belong. */
  away: Set<string>;
  /** In a Draw, the fields the code has something to say of, by the id of their thing. */
  asked: Map<string, { thing: Thing; fields: Set<string> }>;
  /** Texts with an underline that is not their style's, whose words come from a property. */
  underlined: Set<string>;
  page: PageNode | null;
  font: (family: string, weight: number) => Face;
}

/** The font a family has for a weight: `weight` is the one it is drawn in, and `why` says it when that isn't the one asked for. */
export interface Face { font: FontName; weight: number; why?: string }

/** What Figma says of a field. Of a text with several values in it, it says only that. */
export const single = (v: unknown): Held => (typeof v === "symbol" ? "different values" : (v as Held));

/** The code's reason for a value that only says how its row is laid out needs no line in Check. */
export const reason = (v?: Value<unknown>) => (v?.plain && !v.plain.startsWith("layout") ? v.plain : undefined);

/** What the plugin has given a thing before, by its field. */
export const had = (thing: Thing): Record<string, Held> => JSON.parse(note(thing, "last") || "{}");
/** Notes a value given to a field outside `settle`, so that it isn't taken for a person's later. */
export const learn = (thing: Thing, field: string, value: Held) => keep(thing, "last", JSON.stringify({ ...had(thing), [field]: value }));

/** Forgets what the code no longer says anything of. When it does again, what is there is nobody's change of the code's. */
export function forgetUnasked(walk: Walk) {
  for (const { thing, fields } of walk.asked.values()) {
    if ("removed" in thing && thing.removed) continue;
    const last = Object.entries(had(thing));
    const kept = last.filter(([field]) => fields.has(field));
    if (kept.length < last.length) keep(thing, "last", JSON.stringify(Object.fromEntries(kept)));
  }
}

/** What the file has and the code no longer does: said, and left for a person to delete. */
export function gone(walk: Walk, key: string, label: string) {
  walk.changes.push({ key, what: "gone", says: `${label} is no longer in the code. It stays until you delete it` });
  walk.unexplained.push({ layer: label, field: "layer", value: "there", reason: "the code no longer has it" });
}

const isTie = (v: Held): v is { tie: string } => typeof v === "object" && v !== null && "tie" in v;
const isColour = (v: Held): v is Rgba => typeof v === "object" && v !== null && "r" in v;
const isGradient = (v: Held): v is { gradient: Held[]; way: number[] } => typeof v === "object" && v !== null && "gradient" in v;
const isShadow = (v: Held): v is { shadow: string; has: Held[] } => typeof v === "object" && v !== null && "shadow" in v;

/** Whether two values are the same to the eye: Figma keeps numbers in 32 bits, so none comes back quite as it went. */
export function same(a: Held, b: Held): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 0.01;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (isTie(a) && isTie(b)) return a.tie === b.tie;
  if (isColour(a) && isColour(b)) return (["r", "g", "b", "a"] as const).every((c) => Math.abs(a[c] - b[c]) <= 1 / 512);
  if (isGradient(a) && isGradient(b)) return same(a.gradient, b.gradient) && same(a.way, b.way);
  if (isShadow(a) && isShadow(b)) return a.shadow === b.shadow && same(a.has, b.has);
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
  if (isGradient(v)) return `a gradient from ${v.gradient.map(say).join(" to ")}`;
  if (isShadow(v)) return `${v.shadow} (${v.has.map(say).join(", ")})`;
  return typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v);
}

/** A description as Figma keeps it: with nothing at either end, and one kind of line end. */
export const asKept = (description: string) => description.replace(/\r\n?/g, "\n").trim();

const WORDS: Record<string, string> = {
  fills: "fill", strokes: "line", effects: "shadow", fontName: "font", cornerSmoothing: "corners' smoothing", characters: "words", itemSpacing: "gap", cornerRadius: "corners", strokeWeight: "line's width", strokeAlign: "line's side", textStyle: "text style",
  paddingLeft: "left padding", paddingRight: "right padding", paddingTop: "top padding", paddingBottom: "bottom padding", visible: "visibility",
  layoutMode: "direction", primaryAxisAlignItems: "alignment along its direction", counterAxisAlignItems: "alignment across its direction", layoutSizingHorizontal: "horizontal resizing", layoutSizingVertical: "vertical resizing",
  clipsContent: "clip content", strokesIncludedInLayout: "line in the layout", insetX: "distance left and right", insetY: "distance above and below",
  textAutoResize: "resizing", textTruncation: "truncation", textAlignHorizontal: "text alignment", textCase: "case", textDecoration: "decoration",
};
const wordFor = (field: string) => WORDS[field] ?? (field.includes(" ") ? field : field.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`));

/** What Figma's panel calls its constants, where that isn't the same in small letters. */
const CHOICES: Record<string, string> = {
  MIN: "start", MAX: "end", HUG: "hug contents", FILL: "fill container", WIDTH_AND_HEIGHT: "auto width", HEIGHT: "auto height", "textAutoResize NONE": "fixed size", TRUNCATE: "fixed size", DISABLED: "off", ENDING: "on", ORIGINAL: "as typed", true: "on", false: "off",
};
const PINNED: Record<string, string>[] = [{ MIN: "left", MAX: "right", STRETCH: "left and right" }, { MIN: "top", MAX: "bottom", STRETCH: "top and bottom" }];
const CHOSEN = /^(layoutMode|layoutSizing.*|(primary|counter)AxisAlignItems|clipsContent|strokesIncludedInLayout|strokeAlign|constraints|text(AutoResize|Truncation|AlignHorizontal|Case|Decoration)|lineHeight)$/;
/** A field's value as a person reads it. */
function told({ field }: Setting, v: Held): string {
  if ((typeof v !== "string" && typeof v !== "boolean") || !CHOSEN.test(field)) return say(v);
  return String(v).replace(/\b([A-Z_]+|true|false)\b/g, (c, _, at) => (field === "constraints" ? `${PINNED[at ? 1 : 0][c] ?? c.toLowerCase()}${at ? "" : ","}` : CHOICES[`${field} ${c}`] ?? CHOICES[c] ?? c.toLowerCase().replace(/_/g, " ")));
}

const many = (word: string) => /^(words|corners|constraints|max lines)$/.test(word);
/** A field someone changed, as it is said to them. */
const byThem = (label: string, s: Setting, was: Held, now: Held, word = s.called ?? wordFor(s.field)) => `${s.field ? `${label}: ${word}` : label} ${many(word) ? "were" : "was"} changed by hand${s.says || told(s, was) === told(s, now) ? "" : ` from ${told(s, was)} to ${told(s, now)}`}`;

/** What someone did to a thing that is made again in another kind, which has the code's values: said, for it goes with the old one. */
export async function sayTheirs(walk: Walk, thing: Thing, label: string, key: string, settings: Setting[]) {
  const last = had(thing);
  for (const s of settings) {
    if (s.figmas || !(s.field in last)) continue;
    const now = await s.now();
    if (!same(now, last[s.field])) walk.changes.push({ key, what: "by hand", says: byThem(label, s, last[s.field], now) });
  }
}

/**
 * Brings a thing's fields to what the kit says. `label` names it to a person; `quiet` is for a thing just made, whose
 * making was said already.
 */
export async function settle(walk: Walk, thing: Thing, label: string, key: string, settings: Setting[], quiet = false) {
  const last = had(thing);
  let learnt = false;
  if (walk.write) walk.asked.set(thing.id, { thing, fields: new Set([...(walk.asked.get(thing.id)?.fields ?? []), ...settings.map((s) => s.field)]) });
  // What came from another file has new ids. The one that is taken for ours from then on is ours.
  if (walk.write && note(thing, "id") !== thing.id) keep(thing, "id", thing.id);
  for (const s of settings) {
    const now = await s.now();
    const word = s.called ?? wordFor(s.field);
    const right = same(now, s.want);
    if (right) {
      for (const { value, why } of s.each ?? [s.want].flat().map((value) => ({ value, why: s.why }))) {
        if (isTie(value)) walk.tied++;
        else if (why) walk.plain.push({ layer: label, field: word, value: told(s, value), reason: why });
      }
    }
    const byHand = !s.figmas && s.field in last && !same(now, last[s.field]);
    if (!right && !(s.theirs && byHand)) {
      // Two gradients of the same colours read alike: then it is said only that they differ.
      const [is, to] = [told(s, now), told(s, s.want)];
      const says = s.says ?? (is === to ? (many(word) ? "change" : "changes") : undefined);
      walk.unexplained.push({ layer: label, field: word, ...(says ? { value: "not the code's", reason: "the code has another" } : { value: is, reason: `the code has ${to}` }) });
      if (!quiet) {
        const goes = byHand ? undefined : s.goes;
        const what = s.field ? `${goes?.label ?? label}: ${word}` : label;
        walk.changes.push({ key: goes?.key ?? key, what: byHand ? "by hand" : "change", ...(s.aside || goes ? { aside: true } : {}), says: byHand ? byThem(label, s, last[s.field], now) : says ? `${what} ${says}` : `${what} ${many(word) ? "go" : "goes"} from ${is} to ${to}${s.and ? `, and ${s.and}` : ""}` });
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
