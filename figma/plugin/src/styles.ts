// The fonts, and the kit's text styles, each tied to the size, line, weight and font it is made of.
import type { Kit, TextField } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { keyOf, mark } from "./keys.ts";
import { underlineSettings } from "./layers.ts";
import { gone, settle, type Setting, type Walk } from "./settle.ts";

/** What fonts call each weight. */
const WEIGHTS: Record<number, string[]> = {
  100: ["Thin"], 200: ["ExtraLight", "Extra Light"], 300: ["Light"], 400: ["Regular", "Roman", "Book"], 500: ["Medium"],
  600: ["SemiBold", "Semi Bold", "DemiBold", "Demi Bold"], 700: ["Bold"], 800: ["ExtraBold", "Extra Bold"], 900: ["Black", "Heavy"],
};

/** Loads every font the kit's text styles need, or says which is missing. Nothing is drawn in another font. */
export async function loadFonts(kit: Kit): Promise<Walk["font"]> {
  const fonts = new Map<string, FontName>();
  const missing: string[] = [];
  for (const { fields } of kit.textStyles) {
    const family = String(fields.fontFamily.value);
    const weight = Number(fields.fontWeight.value);
    const key = `${family}/${weight}`;
    if (fonts.has(key)) continue;
    for (const style of WEIGHTS[weight] ?? []) {
      try {
        await figma.loadFontAsync({ family, style });
        fonts.set(key, { family, style });
        break;
      } catch {
        // Not by this name: try the next.
      }
    }
    if (!fonts.has(key)) missing.push(`${family} in ${(WEIGHTS[weight]?.[0] ?? String(weight)).toLowerCase()}`);
  }
  if (missing.length) throw new Error(`Figma can't find ${missing.join(" or ")}. Install the font on this computer, start Figma again and draw again. Nothing was drawn.`);
  return (family, weight) => {
    const found = fonts.get(`${family}/${weight}`);
    if (!found) throw new Error(`${family} at ${weight} is in no text style of the kit, so it wasn't loaded.`);
    return found;
  };
}

/**
 * The fonts of the texts and styles that are there already: Figma writes nothing on words whose own font isn't loaded, and
 * a person may have put them in another. One this computer lacks stops everything before anything is written.
 */
export async function loadWritten(walk: Walk) {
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
}

export async function readStyles(walk: Walk) {
  for (const s of await figma.getLocalTextStylesAsync()) {
    const key = keyOf(s);
    if (!key || walk.styles.has(key)) continue;
    walk.styles.set(key, s);
    walk.keys.set(s.id, key);
  }
}

export async function drawStyles(walk: Walk) {
  for (const t of walk.kit.textStyles) {
    let s = walk.styles.get(t.key);
    const fresh = !s;
    if (!s) {
      walk.changes.push({ key: t.key, what: "make", says: `The text style ${t.name}` });
      if (!walk.write) continue;
      s = figma.createTextStyle();
      mark(s, t.key);
      s.name = t.name;
      s.fontName = walk.font(String(t.fields.fontFamily.value), Number(t.fields.fontWeight.value));
      walk.styles.set(t.key, s);
      walk.keys.set(s.id, t.key);
    }
    await settle(walk, s, `The text style ${t.name}`, t.key, settingsOf(walk, t.fields, s), fresh);
  }
  for (const [key, s] of walk.styles) if (!walk.kit.textStyles.some((t) => t.key === key)) gone(walk, key, `The text style ${s.name}`);
}

function settingsOf(walk: Walk, fields: Kit["textStyles"][number]["fields"], s: TextStyle): Setting[] {
  const font = walk.font(String(fields.fontFamily.value), Number(fields.fontWeight.value));
  const plain: Record<TextField, { read: () => string | number; write: () => void }> = {
    fontFamily: { read: () => s.fontName.family, write: () => void (s.fontName = font) },
    fontWeight: { read: () => (s.fontName.style === font.style ? Number(fields.fontWeight.value) : s.fontName.style), write: () => void (s.fontName = font) },
    fontSize: { read: () => s.fontSize, write: () => void (s.fontSize = Number(fields.fontSize.value)) },
    lineHeight: { read: () => (s.lineHeight.unit === "AUTO" ? "AUTO" : s.lineHeight.value), write: () => void (s.lineHeight = fields.lineHeight.value === "AUTO" ? { unit: "AUTO" } : { unit: "PIXELS", value: Number(fields.lineHeight.value) }) },
  };
  const type = (Object.keys(plain) as TextField[]).map((field): Setting => {
    const { tie, value, plain: why } = fields[field];
    return {
      field,
      want: tie ? { tie } : value,
      why,
      now: () => {
        const id = s.boundVariables?.[field]?.id;
        return id ? { tie: walk.keys.get(id) ?? "a variable that isn't the kit's" } : plain[field].read();
      },
      // Writing a font's name would untie both its family and its weight, so a tied field is only ever tied.
      set: () => (tie ? s.setBoundVariable(field, walk.variables.get(tie)!) : plain[field].write()),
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
