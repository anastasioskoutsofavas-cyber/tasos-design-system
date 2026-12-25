// The fonts, and the kit's text styles, each tied to the size, line, weight and font it is made of.
import type { Kit, TextField } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { byKey, keyOf, mark } from "./keys.ts";
import { underlineSettings } from "./layers.ts";
import { gone, settle, type Face, type Setting, type Walk } from "./settle.ts";

/** What fonts call each weight, whatever their capitals, spaces and hyphens. Some call 900 heavy, some 800. */
const NAMES: Record<number, string[]> = {
  100: ["thin", "hairline"], 200: ["extralight", "ultralight"], 300: ["light"], 400: ["regular", "normal", "roman", "plain", "book"], 500: ["medium"],
  600: ["semibold", "demibold", "demi"], 700: ["bold"], 800: ["extrabold", "ultrabold", "heavy"], 900: ["black", "heavy"],
};
const bare = (style: string) => style.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Each family's upright styles, by their weight. */
export type Styles = Map<string, Map<number, string>>;

async function stylesOf(families: Set<string>): Promise<Styles> {
  const named = new Map([...families].map((f) => [f, new Map<string, string>()]));
  for (const { fontName } of await figma.listAvailableFontsAsync()) named.get(fontName.family)?.set(bare(fontName.style), fontName.style);
  return new Map([...named].map(([family, has]) => [family, new Map(Object.entries(NAMES).flatMap(([w, names]) => {
    const name = [...names, `w${Number(w) / 100}`].find((n) => has.has(n));
    return name ? [[Number(w), has.get(name)!]] : [];
  }))]));
}

/** The weights a font has next to one it lacks, the one a browser takes first: up to 500 for 400 and more, the lighter below that, the bolder above. */
function beside(has: Map<number, string>, weight: number): number[] {
  const lighter = [...has.keys()].filter((w) => w < weight).slice(-1);
  const bolder = [...has.keys()].filter((w) => w > weight).slice(0, 1);
  return weight > 500 || (weight >= 400 && bolder[0] <= 500) ? [...bolder, ...lighter] : [...lighter, ...bolder];
}

/** A style's weight as a number, where its name says it. */
const weightOf = (style: string) => Number(Object.keys(NAMES).find((w) => [...NAMES[Number(w)], `w${Number(w) / 100}`].includes(bare(style))) ?? NaN);
/** A font's weight as a number, where how it is varied or its style's name says it. */
const numberOf = (f: FontName) => f.variationSettings?.wght ?? weightOf(f.style);

/**
 * What a font is called to a person: by its style, or by its weight where that isn't the style's own. Figma says how a font
 * is varied of each of its styles, also of those nobody varied.
 */
export function calledFont({ family, style, variationSettings }: FontName): string {
  const [weight, own] = [variationSettings?.wght, weightOf(style)];
  return `${family} ${weight && own && weight !== own ? weight : style}`;
}

/**
 * Loads every font the kit's text styles need, or says which is missing. A weight between the named ones is drawn as it is
 * where the font can be varied, else in the nearest the font has, which the plan says: nothing is drawn in another font.
 */
export async function loadFonts(kit: Kit): Promise<{ font: Walk["font"]; styles: Styles }> {
  const styles = await stylesOf(new Set(kit.textStyles.map(({ fields }) => String(fields.fontFamily.value))));
  const fonts = new Map<string, Face>();
  const missing = new Set<string>();
  for (const { fields } of kit.textStyles) {
    const family = String(fields.fontFamily.value);
    const weight = Number(fields.fontWeight.value);
    const has = styles.get(family)!;
    const [near] = beside(has, weight);
    const style = has.get(weight) ?? has.get(near);
    const varied = !has.has(weight) && style !== undefined && Boolean(figma.getFontFamilyVariationAxes(family)?.includes("wght"));
    if (!style || (!has.has(weight) && !varied && NAMES[weight])) {
      missing.add(style ? `${family} in ${NAMES[weight][0]}` : family);
      continue;
    }
    const font: FontName = { family, style };
    await figma.loadFontAsync(font).catch(() => missing.add(`${family} ${style}`));
    fonts.set(`${family}/${weight}`, has.has(weight) ? { font, weight }
      : varied ? { font: { ...font, variationSettings: { wght: weight } }, weight }
      : { font, weight: near, why: `${family} has no weight ${weight} in Figma, so its ${style}, the nearest, is used` });
  }
  if (missing.size) throw new Error(`Figma can't find ${[...missing].join(" or ")}. Install the font on this computer, start Figma again and draw again. Nothing was drawn.`);
  return { styles, font: (family, weight) => {
    const found = fonts.get(`${family}/${weight}`);
    if (!found) throw new Error(`${family} at ${weight} is in no text style of the kit, so it wasn't loaded.`);
    return found;
  } };
}

/**
 * The fonts of the texts and styles that are there already: Figma writes nothing on words whose own font isn't loaded, and
 * a person may have put them in another. One this computer lacks stops everything before anything is written.
 */
export async function loadWritten(walk: Walk, styles: Styles) {
  const fonts = new Map<string, { font: FontName; where: string }>();
  const add = (font: FontName, where: string) => void fonts.set(`${font.family} ${font.style}`, { font, where });
  const look = (n: SceneNode) => {
    if (n.type === "TEXT") {
      if (!keyOf(n)) return;
      const used = n.characters.length ? n.getRangeAllFontNames(0, n.characters.length) : [n.fontName as FontName];
      if (n.hasMissingFont) throw new Error(`Figma can't find ${used.map((f) => `${f.family} ${f.style}`).join(" or ")}, which "${n.characters}" is written in. Install that font, or give those words another, and choose the kit again. Nothing was drawn.`);
      used.forEach((f) => add(f, n.name));
    } else if (n.type === "INSTANCE" ? keyOf(n) && !walk.looks.has(keyOf(n)) : ["FRAME", "COMPONENT_SET", "COMPONENT", "SLOT", "GROUP"].includes(n.type)) (n as FrameNode).children.forEach(look);
  };
  // What a section or a frame holds of ours is in the list by itself.
  for (const n of walk.tops.values()) if (n.type !== "SECTION") look(n);
  for (const s of walk.styles.values()) add(s.fontName, s.name);
  for (const { font, where } of fonts.values()) {
    try {
      await figma.loadFontAsync(font);
    } catch {
      throw new Error(`Figma can't find ${font.family} ${font.style}, which ${where} is in. Install that font, or choose another there, and choose the kit again. Nothing was drawn.`);
    }
  }
  // When a token gets another font, all that is tied to it is in that one from then on, in the weight it had.
  for (const weight of new Set([...fonts.values()].map(({ font }) => numberOf(font)))) {
    for (const [family, has] of styles) for (const w of has.has(weight) ? [weight] : beside(has, weight)) await figma.loadFontAsync({ family, style: has.get(w)! }).catch(() => {});
  }
}

export async function readStyles(walk: Walk) {
  for (const [key, s] of byKey(await figma.getLocalTextStylesAsync())) {
    walk.styles.set(key, s);
    walk.keys.set(s.id, key);
  }
}

export async function drawStyles(walk: Walk) {
  for (const t of walk.kit.textStyles) {
    let s = walk.styles.get(t.key);
    const fresh = !s;
    if (!s) {
      const { why } = walk.font(String(t.fields.fontFamily.value), Number(t.fields.fontWeight.value));
      walk.changes.push({ key: t.key, what: "make", says: `The text style ${t.name}${why ? `: ${why}` : ""}` });
      if (!walk.write) continue;
      s = figma.createTextStyle();
      mark(s, t.key);
      s.name = t.name;
      walk.styles.set(t.key, s);
      walk.keys.set(s.id, t.key);
    }
    await settle(walk, s, `The text style ${t.name}`, t.key, settingsOf(walk, t.fields, s), fresh);
  }
  for (const [key, s] of walk.styles) if (!walk.kit.textStyles.some((t) => t.key === key)) gone(walk, key, `The text style ${s.name}`);
}

function settingsOf(walk: Walk, fields: Kit["textStyles"][number]["fields"], s: TextStyle): Setting[] {
  const { font, weight, why } = walk.font(String(fields.fontFamily.value), Number(fields.fontWeight.value));
  const put = font.variationSettings && !fields.fontWeight.tie;
  /** What is tied and why, where the font's weight allows it. */
  const own: Kit["textStyles"][number]["fields"] = {
    ...fields,
    ...(put && fields.fontFamily.tie ? { fontFamily: { value: font.family, plain: `Figma puts a weight of ${weight} back to a named one when the font is tied to a variable` } } : {}),
    ...(why ? { fontWeight: { value: weight, plain: why } } : {}),
  };
  // The whole name in one go: one at a time, a style passes through a font that isn't loaded. That unties both, so they are tied again, the weight last.
  const named = () => {
    s.fontName = font;
    for (const f of ["fontFamily", "fontWeight"] as const) if (own[f].tie) s.setBoundVariable(f, walk.variables.get(own[f].tie!)!);
  };
  const isIt = () => s.fontName.style === font.style && (s.fontName.variationSettings?.wght ?? weight) === weight;
  const plain: Record<TextField, { read: () => string | number; write: () => void }> = {
    fontFamily: { read: () => s.fontName.family, write: named },
    fontWeight: { read: () => (isIt() ? weight : numberOf(s.fontName) || s.fontName.style), write: named },
    fontSize: { read: () => s.fontSize, write: () => void (s.fontSize = Number(fields.fontSize.value)) },
    lineHeight: { read: () => (s.lineHeight.unit === "AUTO" ? "AUTO" : s.lineHeight.value), write: () => void (s.lineHeight = fields.lineHeight.value === "AUTO" ? { unit: "AUTO" } : { unit: "PIXELS", value: Number(fields.lineHeight.value) }) },
  };
  const type = (Object.keys(plain) as TextField[]).map((field): Setting => {
    const { tie, value, plain: why } = own[field];
    return {
      field,
      want: tie ? { tie } : value,
      why,
      now: () => {
        const id = s.boundVariables?.[field]?.id;
        return id ? { tie: walk.keys.get(id) ?? "a variable that isn't the kit's" } : plain[field].read();
      },
      set: () => (tie && plain[field].write !== named ? s.setBoundVariable(field, walk.variables.get(tie)!) : plain[field].write()),
    };
  });
  const { letterSpacing: space, textCase } = fields;
  const cased = String(textCase?.value ?? "ORIGINAL") as TextStyle["textCase"];
  const letters: Setting[] = [
    {
      field: "letterSpacing",
      want: space?.tie ? { tie: space.tie } : (space?.value ?? 0),
      why: space?.plain,
      now: () => {
        const id = s.boundVariables?.letterSpacing?.id;
        if (id) return { tie: walk.keys.get(id) ?? "a variable that isn't the kit's" };
        const { unit, value } = s.letterSpacing;
        return unit === "PIXELS" || !value ? value : `${value}%`;
      },
      set: () => {
        if (space?.tie) return s.setBoundVariable("letterSpacing", walk.variables.get(space.tie)!);
        if (s.boundVariables?.letterSpacing) s.setBoundVariable("letterSpacing", null);
        s.letterSpacing = { unit: "PIXELS", value: Number(space?.value ?? 0) };
      },
    },
    { field: "textCase", want: cased, why: textCase?.plain, now: () => s.textCase, set: () => void (s.textCase = cased) },
  ];
  return [...type, ...letters, ...underlineSettings(s, fields as Parameters<typeof underlineSettings>[1])];
}
