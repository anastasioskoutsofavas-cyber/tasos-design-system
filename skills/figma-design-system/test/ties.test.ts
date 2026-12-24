// How see-through a layer is: what a variable gives it, Figma counts in hundredths, so a token of 0.5 would leave next to
// nothing to see. Real Figma said so: tied to 0.5 a layer's opacity is 0.005, tied to 50 it is 0.5.
import { expect, test } from "vitest";
import { checkKit, type Kit, type Variable } from "../scripts/kit-format.mjs";
import { inHundredths } from "../scripts/ties.mjs";
import { smallKit } from "./small-kit.js";

const SIZE = "Size and type";
const token = (name: string, value: Variable["value"], more: Partial<Variable> = {}): Variable => ({ key: `${SIZE}/${name}`, collection: SIZE, name, type: "FLOAT", value, css: `--${name.split("@")[0]}`, code: typeof value === "number" ? String(value) : "var(--half)", from: `--${name}`, about: "", scopes: [], ...more });
/** The small kit with these tokens too, and its labels half seen through, by the first of them if it says so. */
function faded(tokens: Variable[], tie = `${SIZE}/faded`): Kit {
  const kit = smallKit();
  kit.variables.push(...tokens);
  for (const v of kit.components[0].variants) v.tree.fields.opacity = { value: 0.5, tie };
  return kit;
}
const numbers = (kit: Kit) => Object.fromEntries(kit.variables.filter((v) => v.type === "FLOAT").map((v) => [v.name, v.value]));
const LINK = { link: `${SIZE}/half` };

test("a token that says how much is seen through is in hundredths, with all it links to and what it is at other widths", () => {
  const kit = faded([token("faded", LINK), token("half", 0.5, { scopes: ["GAP"] }), token("faded@768", 0.07)]);
  inHundredths(kit);
  expect(numbers(kit)).toEqual({ "space/2": 8, faded: LINK, half: 50, "faded@768": 7 });
  expect(kit.variables.slice(-3).map((v) => [v.code, v.scopes])).toEqual([["var(--half)", ["OPACITY"]], ["0.5", ["OPACITY"]], ["0.07", ["OPACITY"]]]);
  expect(kit.components[0].variants[0].tree.fields.opacity).toEqual({ value: 0.5, tie: `${SIZE}/faded` });
  expect(checkKit(kit)).toEqual([]);
});

test("one that something else is tied to as well stays as the code has it, and the layer has its own number, with the reason", () => {
  const kit = faded([token("faded", LINK), token("half", 0.5)]);
  kit.components[1].variants[0].tree.fields.strokeWeight = { value: 0.5, tie: `${SIZE}/half` };
  inHundredths(kit);
  expect(numbers(kit)).toEqual({ "space/2": 8, faded: LINK, half: 0.5 });
  expect(kit.components[0].variants.map((v) => v.tree.fields.opacity)).toEqual(Array(2).fill({ value: 0.5, plain: expect.stringMatching(/^--faded is 0\.5.*hundredths.*something else/) }));
  expect(checkKit(kit)).toEqual([]);
});

test("one named for it is in hundredths though no layer here shows it, unless the project counts that way itself", () => {
  const named = (...tokens: [string, number][]) => {
    const kit = smallKit();
    kit.variables.push(...tokens.map(([name, value]) => token(name, value)));
    inHundredths(kit);
    return kit.variables.slice(-tokens.length).map((v) => v.value);
  };
  expect(named(["opacity-muted", 0.4], ["opacity-full", 1], ["scale", 0.8])).toEqual([40, 100, 0.8]);
  expect(named(["opacity-50", 50], ["opacity-1", 1])).toEqual([50, 1]);
});

test("a kit whose layer would be seen through more or less than in the code is refused", () => {
  expect(checkKit(faded([token("faded", LINK), token("half", 0.5)]))).toEqual([expect.stringMatching(/^Label, Theme=Light: label's opacity is 0\.5.*faded.*0\.5.*50/), expect.stringMatching(/^Label, Theme=Dark/)]);
  expect(checkKit(faded([token("faded", LINK), token("half", 50)]))).toEqual([]);
});
