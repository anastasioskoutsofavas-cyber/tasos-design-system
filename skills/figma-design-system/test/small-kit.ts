// A small, good kit, made up: a brand colour in light and dark, one space, one text style, a Label with words, and a
// Card that holds a Label and takes anything in its slot. The tests spoil a copy of it, one thing at a time.
import type { Kit } from "../scripts/kit-format.mjs";

const ink = (n: number) => ({ r: n, g: n, b: n, a: 1 });

export function smallKit(): Kit {
  const label = (theme: "Light" | "Dark") => ({
    look: { Theme: theme },
    size: { width: 40, height: 20 },
    texts: 1,
    picture: `label-${theme.toLowerCase()}.png`,
    tree: {
      name: "label",
      kind: "frame" as const,
      fields: { paddingLeft: { value: 8, tie: "Size and type/space/2" }, itemSpacing: { value: 3, plain: "label.css: gap" } },
      fills: [{ value: ink(theme === "Light" ? 1 : 0), tie: `Colour ${theme.toLowerCase()}/color/brand` }],
      layers: [{ name: "words", kind: "text" as const, fields: {}, prop: "Words", style: "style/Body" }],
    },
  });
  const card = (theme: "Light" | "Dark") => ({
    look: { Theme: theme },
    size: { width: 200, height: 80 },
    texts: 1,
    picture: `card-${theme.toLowerCase()}.png`,
    tree: {
      name: "card",
      kind: "frame" as const,
      fields: {},
      layers: [
        { name: "label", kind: "copy" as const, fields: {}, of: "label", look: { Theme: theme }, set: { Words: "New" } },
        { name: "content", kind: "slot" as const, fields: {}, prop: "Content" },
      ],
    },
  });
  return {
    format: 2,
    project: "small",
    version: "1.0.0",
    commit: "abc1234",
    ground: { paper: "color/brand", ink: "color/brand" },
    chosenFonts: [],
    variables: [
      { key: "Colour light/color/brand", collection: "Colour light", name: "color/brand", type: "COLOR", value: ink(1), css: "--brand", code: "#ffffff", from: "--brand", about: "", scopes: ["FRAME_FILL"] },
      { key: "Colour dark/color/brand", collection: "Colour dark", name: "color/brand", type: "COLOR", value: ink(0), css: "--brand", code: "#000000", from: "--brand", about: "", scopes: ["FRAME_FILL"] },
      { key: "Size and type/space/2", collection: "Size and type", name: "space/2", type: "FLOAT", value: 8, css: "--space-2", code: "0.5rem", from: "--space-2", about: "", scopes: ["GAP"] },
      { key: "Size and type/prompt", collection: "Size and type", name: "prompt", type: "STRING", value: "~ %", css: "--prompt", code: '"~ %"', from: "--prompt", about: "", scopes: [] },
    ],
    skipped: [{ from: "--scale", css: "--scale", reason: "worked out from a size" }],
    textStyles: [
      { key: "style/Body", name: "Body", fields: { fontFamily: { value: "Inter", plain: "label.css: font" }, fontSize: { value: 14, plain: "label.css: font" }, fontWeight: { value: 400, plain: "label.css: font" }, lineHeight: { value: 20, plain: "label.css: font" } } },
    ],
    components: [
      { key: "label", name: "Label", level: "Atoms", about: "A word.", story: "atoms-label--plain", props: [{ name: "Words", kind: "TEXT", default: "New" }], variants: [label("Light"), label("Dark")] },
      { key: "card", name: "Card", level: "Molecules", about: "A box.", story: "molecules-card--plain", props: [{ name: "Content", kind: "SLOT", offers: ["label"] }], variants: [card("Light"), card("Dark")] },
    ],
    examples: [
      { key: "example/label", name: "A label", theme: "Light", tree: { name: "label", kind: "copy", fields: {}, of: "label", look: { Theme: "Light" }, set: { Words: "Sale" } } },
    ],
  };
}
