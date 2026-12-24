// A web value becomes one Figma can take: numbers of pixels and milliseconds, colours from 0 to 1, a font everyone can
// load. What can't is refused by name, never guessed.
import { expect, test } from "vitest";
import { translate } from "../scripts/translate.mjs";

test.each<[string, unknown, Parameters<typeof translate>[1]?]>([
  ["1.25rem", 20],
  ["24px", 24],
  ["0", 0],
  ["-4px", -4],
  ["700", 700],
  ["1.06s", 1060],
  ["240ms", 240],
  ["50%", 9999, { round: true }],
  ["1lh", 22, { size: 14, line: 22 }],
  ["cubic-bezier(0.2, 0, 0, 1)", [0.2, 0, 0, 1]],
  ["5 4", [5, 4]],
  ["#fff", { r: 1, g: 1, b: 1, a: 1 }],
  ["#1d7374", { r: 29 / 255, g: 115 / 255, b: 116 / 255, a: 1 }],
  ["#00000080", { r: 0, g: 0, b: 0, a: 128 / 255 }],
  ["rgb(0 0 0 / 0.25)", { r: 0, g: 0, b: 0, a: 0.25 }],
  ["rgba(255, 0, 0, 50%)", { r: 1, g: 0, b: 0, a: 0.5 }],
  ['"~ %"', "~ %"],
  ['"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace', "JetBrains Mono"],
  ['ui-monospace, "SF Mono", "JetBrains Mono", monospace', "JetBrains Mono"],
])("%s", (css, value, at) => {
  expect(translate(css, at)).toEqual(value);
});

test("2ch follows the size of the text: a letter is 0.6 of it", () => {
  expect(translate("2ch", { size: 14, line: 22 })).toBeCloseTo(16.8, 10);
  expect(translate("2ch", { size: 12, line: 18 })).toBeCloseTo(14.4, 10);
});

test.each(["calc(1px + 1em)", "2ch", "50%", "clamp(1rem, 2vw, 3rem)", "-apple-system, system-ui, sans-serif", ""])("refuses %s, naming it", (css) => {
  expect(() => translate(css)).toThrow(css || "empty");
});
