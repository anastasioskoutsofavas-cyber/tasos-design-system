// Compare: each part in Figma against its size and its picture from the code.
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import type { Kit } from "../../../skills/figma-design-system/scripts/kit-format.mjs";
import { compareSizes, pictureOf } from "../src/compare.ts";
import { draw } from "../src/draw.ts";
import { keyOf } from "../src/keys.ts";
import { standIn } from "./figma.ts";

// Each draws the whole kit, some of them many times: seconds, on a busy computer.
vi.setConfig({ testTimeout: 30_000 });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const kit: Kit = JSON.parse(readFileSync(new URL("../../kit/kit.json", import.meta.url), "utf8"));
const drawn = (key: string): Any => (figma.currentPage as Any).findOne((n: Any) => keyOf(n) === key);
const at = async (part: string, look: string, k = kit) => (await compareSizes(k)).find((c) => c.part === part && c.look === look)!;
/** The kit with this look's size in the code changed. */
const sized = (key: string, by: { width?: number; height?: number }) => {
  const next = structuredClone(kit);
  const { size } = next.components.find((c) => c.key === key)!.variants[0];
  const real = drawn(key).children[0];
  Object.assign(size, { width: real.width + (by.width ?? 0), height: real.height + (by.height ?? 0) });
  return next;
};

beforeEach(async () => {
  (globalThis as Any).figma = standIn().figma;
  await draw(kit);
});

test("every look of every part is compared, and they are all as big as in the code", async () => {
  const all = await compareSizes(kit);
  expect(all).toHaveLength(36);
  expect(all.filter((c) => !c.ok)).toEqual([]);
  expect(await at("Theme switch", "Theme=Light, State=Rest")).toMatchObject({ code: { width: 24, height: 24 }, figma: { width: 24, height: 24 }, picture: "pictures/theme-switch-light-rest.png" });
});

test("within half a pixel passes, and more fails", async () => {
  const lights = (by: object) => at("Lights", "Theme=Light", sized("lights", by)).then((c) => c.ok);
  expect(await Promise.all([lights({ width: 0.5 }), lights({ width: -0.5 }), lights({ height: 0.5 }), lights({ width: 0.6 }), lights({ height: 0.6 })])).toEqual([true, true, true, false, false]);
});

test("a width gets one pixel more for each piece of text, a height doesn't", async () => {
  const path = (by: object) => at("Path title", "Theme=Light", sized("path-title", by)).then((c) => c.ok);
  expect(await Promise.all([path({ width: 2.4 }), path({ width: 2.6 }), path({ height: 0.6 })])).toEqual([true, false, false]);
});

test("a look that isn't there fails: it isn't passed over", async () => {
  drawn("chip/Theme=Dark, Fill=Focus").remove();
  expect(await at("Chip", "Theme=Dark, Fill=Focus")).toMatchObject({ figma: null, ok: false });
  expect(await compareSizes(kit)).toHaveLength(36);
});

test("a part's picture comes with what is outside it, where it is, and its theme's paper", async () => {
  const all = await compareSizes(kit);
  const focus = await pictureOf(kit, all.findIndex((c) => c.part === "Link" && c.look === "Theme=Dark, State=Focus"));
  expect(focus!.png.length).toBeGreaterThan(0);
  // The keyboard's ring is 4 to the left of its Link: the picture starts there.
  expect(focus!.x).toBeCloseTo(-4, 1);
  expect(focus!.width).toBeGreaterThan(117.6 + 7);
  expect(focus!.paper).toBe("#181818");
  // Or a paper of the dark theme's own.
  const own = { ...kit, ground: { ...kit.ground, dark: { paper: "color/ink", ink: "color/paper" } } };
  const paper = async (look: string) => (await pictureOf(own, all.findIndex((c) => c.part === "Link" && c.look === look)))!.paper;
  expect([await paper("Theme=Light, State=Rest") === focus!.paper, await paper("Theme=Dark, State=Rest")]).toEqual([false, "#e4e4e4"]);
  drawn("chip/Theme=Dark, Fill=Focus").remove();
  expect(await pictureOf(kit, all.findIndex((c) => c.look === "Theme=Dark, Fill=Focus"))).toBeNull();
});
