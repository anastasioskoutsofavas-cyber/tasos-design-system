// Tokens kept as CSS variables, read from a made-up stylesheet: links stay links, the dark theme and the wider screens
// find their places, and what can't be a variable is listed with its reason.
import { expect, test } from "vitest";
import { cssTokens } from "../scripts/css-tokens.mjs";

const css = `
/* A shop. */
:root { --teal-600: #0d9488; --brand: var(--teal-600); --paper: #ffffff; --night-only-pair: #111111;
  --space-1: 0.25rem; --space-2: .5rem; --radius-card: 12px; --font-body: "Inter", sans-serif; --odd: calc(1px + 1em); --follows: var(--odd); }
@media (min-width: 900px) { :root { --space-2: 1rem; } }
@media print { :root { --paper: #eeeeee; } }
[data-mode="night"] { --paper: #101010; --brand: #5eead4; }
.card { --paper: red; padding: var(--space-1); }
`;
const { variables, skipped } = cssTokens(css, { dark: '[data-mode="night"]' });
const find = (collection: string, name: string) => variables.find((v) => v.collection === collection && v.name === name);

test("a variable that names another is a link to it", () => {
  expect(find("Colour light", "brand")?.value).toEqual({ link: find("Colour light", "teal-600")?.key });
  expect(find("Colour light", "brand")?.type).toBe("COLOR");
  expect(find("Colour light", "brand")?.css).toBe("--brand");
});

test("the dark theme's values are in Colour dark, and a colour without one keeps its own", () => {
  expect(find("Colour dark", "paper")?.code).toBe("#101010");
  expect(find("Colour light", "paper")?.code).toBe("#ffffff");
  expect(find("Colour dark", "brand")?.code).toBe("#5eead4");
  expect(find("Colour dark", "teal-600")?.value).toEqual(find("Colour light", "teal-600")?.value);
  const names = (c: string) => variables.filter((v) => v.collection === c).map((v) => v.name).sort();
  expect(names("Colour dark")).toEqual(names("Colour light"));
});

test("names that share a first word are grouped, and a value per screen width is a variable each", () => {
  expect(find("Size and type", "space/1")?.value).toBe(4);
  expect(find("Size and type", "space/2/0")?.value).toBe(8);
  expect(find("Size and type", "space/2/900")?.value).toBe(16);
  expect(find("Size and type", "radius-card")?.scopes).toEqual(["CORNER_RADIUS"]);
  expect(find("Size and type", "font-body")).toMatchObject({ value: "Inter", scopes: ["FONT_FAMILY"] });
});

test("what can't be a variable is skipped by name, with its reason, and so is what follows it", () => {
  expect(skipped).toEqual([
    { from: "--odd", css: "--odd", reason: expect.stringContaining("calc(1px + 1em)") },
    { from: "--follows", css: "--follows", reason: expect.stringContaining("--odd") },
  ]);
});
