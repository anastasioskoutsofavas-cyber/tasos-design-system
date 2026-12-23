import { expect, test } from "vitest";
import { reportOf } from "../scripts/generate.mjs";
import type { Kit, Layer } from "../scripts/kit-format.mjs";

const layer = (name: string, more: Partial<Layer> = {}): Layer => ({ name, kind: "frame", fields: {}, ...more });
const kit = (tree: Layer, skipped: Kit["skipped"] = []) =>
  ({
    commit: "4de22d02d4",
    variables: [{}, {}],
    skipped,
    components: [{ name: "Card", variants: (["Light", "Dark"] as const).map((Theme) => ({ look: { Theme }, tree })) }],
  }) as unknown as Kit;

test("the report says what couldn't be drawn in any layer, however deep, once for looks that share it", () => {
  const deep = layer("card", {
    note: "It has a picture or a gradient behind it, which isn't drawn.",
    layers: [layer("body", { kind: "slot", layers: [layer("badge", { note: "It has a shadow, which isn't drawn (0 1px 2px)." })] })],
  });
  expect(reportOf(kit(deep))).toEqual([
    "2 variables, 1 part in 2 looks, from 4de22d02d4.",
    "Card: It has a picture or a gradient behind it, which isn't drawn.",
    "Card, badge: It has a shadow, which isn't drawn (0 1px 2px).",
  ]);
});

test("a note in a copy's slot is said too, and each token that isn't a variable, with its reason", () => {
  const copy = layer("frame", { layers: [layer("bar", { kind: "copy", of: "bar", slots: { Body: [layer("tag", { note: "Its line isn't solid; it is drawn solid." })] } })] });
  expect(reportOf(kit(copy, [{ from: "--fluid", css: "--fluid", reason: "Figma can't work out calc(100% - 2rem)." }]))).toEqual([
    "2 variables, 1 part in 2 looks, from 4de22d02d4.",
    "--fluid isn't a variable: Figma can't work out calc(100% - 2rem).",
    "Card, tag: Its line isn't solid; it is drawn solid.",
  ]);
});
