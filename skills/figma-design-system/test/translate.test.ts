// A web value becomes one Figma can take: numbers of pixels and milliseconds, colours from 0 to 1, a font everyone can
// load. What can't is refused by name, never guessed.
import { expect, test } from "vitest";
import { asWritten, fontFirst, translate, wrongFonts } from "../scripts/translate.mjs";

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
  ['"Inter", "chosen for Figma", system-ui, sans-serif', "Inter"],
  ['"Arial", "chosen for Figma", system-ui, sans-serif', "Arial"],
])("%s", (css, value, at) => {
  expect(translate(css, at)).toEqual(value);
});

test("2ch follows the size of the text: a letter is 0.6 of it", () => {
  expect(translate("2ch", { size: 14, line: 22 })).toBeCloseTo(16.8, 10);
  expect(translate("2ch", { size: 12, line: 18 })).toBeCloseTo(14.4, 10);
});

test.each(["calc(1px + 1em)", "2ch", "50%", "clamp(1rem, 2vw, 3rem)", ""])("refuses %s, naming it", (css) => {
  expect(() => translate(css)).toThrow(css || "empty");
});

test.each<[string, string]>([
  ['ui-monospace, "SF Mono", "JetBrains Mono", monospace', "monospace"],
  ["SFMono-Regular, Menlo, Consolas", "monospace"],
  ["-apple-system, BlinkMacSystemFont, Roboto, sans-serif", "sans-serif"],
  ["Verdana", "sans-serif"],
  ['Georgia, "Times New Roman", serif', "serif"],
])("the first font decides: %s waits for a person's choice, and says of which kind", (list, kind) => {
  expect(() => translate(list)).toThrow(new RegExp(`^${list.split(",")[0].replace(/"/g, "")} comes with a computer.*Ask.*fonts: \\{ "${kind}": `));
  const chosen = fontFirst(list, { chosen: { [kind]: "Fern Sans" } })!;
  expect(translate(chosen)).toBe("Fern Sans");
  expect(asWritten(chosen)).toEqual({ written: list, chosen: "Fern Sans" });
  expect(fontFirst(chosen, { chosen: { [kind]: "Fern Sans" } })).toBeUndefined();
  expect(fontFirst(list, {})).toBeUndefined();
});

test("a font the page loads itself needs no one's choice, unless one that is always there stands before it", () => {
  const fonts = { loaded: ["jetbrains mono"], chosen: { monospace: "Roboto Mono", "sans-serif": "Inter" } };
  const list = 'ui-monospace, "SF Mono", Menlo, "JetBrains Mono", monospace';
  expect(translate(fontFirst(list, fonts)!)).toBe("JetBrains Mono");
  expect(asWritten(fontFirst(list, fonts)!)).toEqual({ written: list, chosen: undefined });
  expect(translate(fontFirst('system-ui, "JetBrains Mono"', fonts)!)).toBe("Roboto Mono");
  expect(fontFirst('system-ui, "JetBrains Mono"', { loaded: fonts.loaded })).toBeUndefined();
});

test("a font of the project's own is never changed for another, nor is what isn't a font", () => {
  for (const v of ['"Fern Sans", system-ui, sans-serif', "var(--font-ui)", "24px", "#fff", ""]) {
    expect(fontFirst(v, { loaded: ["inter"], chosen: { "sans-serif": "Inter", serif: "Inter", monospace: "Inter" } })).toBeUndefined();
    expect(asWritten(v)).toEqual({ written: v, chosen: undefined });
  }
});

test("fonts chosen in the settings are named by kind, one for each", () => {
  expect(wrongFonts(undefined)).toEqual([]);
  expect(wrongFonts({ "sans-serif": "Inter", serif: "Noto Serif", monospace: "Roboto Mono" })).toEqual([]);
  expect(wrongFonts({ sans: "Inter" })).toEqual([expect.stringMatching(/"sans".*"sans-serif", "serif", "monospace"/)]);
  expect(wrongFonts({ serif: "Lora, serif" })).toEqual([expect.stringMatching(/"Lora, serif".*one font, such as "Noto Serif"/)]);
  expect(wrongFonts({ serif: 400 })).toHaveLength(1);
  expect(wrongFonts("Inter")).toEqual([expect.stringContaining('{ "sans-serif": "Inter" }')]);
  // Or by the name a package made up for one.
  expect(wrongFonts({ "Open Sans Variable": "Open Sans", __Inter_d65c78: "Inter" })).toEqual([]);
  expect(wrongFonts({ "Open Sans Variable": "Open Sans, sans-serif" })).toEqual([expect.stringMatching(/for "Open Sans Variable".*one font, such as "Open Sans"/)]);
});

test("a list of fonts is read whatever script its names are in, and whatever signs those in quotes hold", () => {
  expect(translate('"Nunito Sans", "ヒラギノ角ゴ ProN W3", "メイリオ", sans-serif')).toBe("Nunito Sans");
  expect(translate('Söhne, -apple-system, ".SFNSText-Regular", sans-serif')).toBe("Söhne");
  const list = 'system-ui, "ヒラギノ角ゴ ProN W3", sans-serif';
  expect(translate(fontFirst(list, { chosen: { "sans-serif": "Inter" } })!)).toBe("Inter");
});

test.each(["640px, 768px, 1024px", "100ms, 200ms", "13, 110, 253", "opacity 200ms, transform 200ms", "8px 16px"])("a list that isn't of fonts is refused whole, not cut to its first: %s", (css) => {
  expect(() => translate(css)).toThrow(css);
});
