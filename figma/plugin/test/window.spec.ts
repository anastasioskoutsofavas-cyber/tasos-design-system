// The plugin's window, in a browser: what it asks of the plugin, and what it shows of the answers.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const KIT = here("../../kit");
const kit = JSON.parse(readFileSync(`${KIT}/kit.json`, "utf8"));
const answer = (page: Page, message: object) => page.evaluate((m) => window.postMessage({ pluginMessage: m }, "*"), message);
const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: { ask: string; at?: number }[] }).asked.map(({ ask, at }) => (at === undefined ? ask : `${ask} ${at}`)));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 640 });
  await page.addInitScript(() => {
    const seen: unknown[] = ((window as unknown as { asked: unknown[] }).asked = []);
    window.addEventListener("message", (e) => e.data.pluginMessage?.ask && seen.push(e.data.pluginMessage));
  });
  await page.goto(`file://${here("../ui.html")}`);
  await page.getByLabel("Choose the kit's folder").setInputFiles(KIT);
  await expect.poll(() => asked(page)).toEqual(["plan"]);
});

test("a folder is asked for, and one without a kit is said to have none", async ({ page }) => {
  expect(await page.getByLabel("Choose the kit's folder").getAttribute("webkitdirectory")).not.toBeNull();
  await page.getByLabel("Choose the kit's folder").setInputFiles(here("../src"));
  await expect(page.getByRole("status")).toContainText("kit.json");
  await expect(page.getByRole("button", { name: "Draw" })).toBeDisabled();
});

test("the plan is read before Draw can be pressed, and what is gone gives nothing to draw", async ({ page }) => {
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: true, changes: [{ what: "by hand", says: "color/ink was changed by hand from #000000 to #ff0000" }, { what: "make", says: "Chip" }] });
  await expect(page.getByRole("listitem")).toHaveText([/by hand.*Drawing writes the code's value over it/, "Make: Chip"]);
  await page.getByRole("button", { name: "Draw" }).click();
  await expect.poll(() => asked(page)).toEqual(["plan", "draw"]);
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: true, changes: [{ what: "gone", says: "Link is no longer in the code" }] });
  await expect(page.getByRole("button", { name: "Draw" })).toBeDisabled();
  await expect(page.getByRole("listitem")).toHaveText(["Link is no longer in the code"]);
});

test("a file that changed since the plan was read: the plan is shown again, and nothing is drawn until the next yes", async ({ page }) => {
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: true, changes: [{ what: "change", says: "Chip: gap goes from 4 to 8" }] });
  await page.getByRole("button", { name: "Draw" }).click();
  await expect(page.getByRole("button", { name: "Draw" })).toBeDisabled();
  await answer(page, { say: "plan", project: "small 1.0.0", again: true, drawn: true, changes: [{ what: "by hand", says: "Chip: fill was changed by hand" }, { what: "change", says: "Chip: gap goes from 4 to 8" }] });
  await expect(page.getByRole("status")).toContainText("changed since you read this, so nothing is drawn yet");
  await expect(page.getByRole("listitem")).toHaveText([/Chip: fill was changed by hand/, "Chip: gap goes from 4 to 8"]);
  await page.getByRole("button", { name: "Draw" }).click();
  await expect.poll(() => asked(page)).toEqual(["plan", "draw", "draw"]);
});

test("Check and Compare wait until something is drawn", async ({ page }) => {
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: false, changes: [{ what: "make", says: "Chip" }] });
  for (const name of ["Check", "Compare"]) await expect(page.getByRole("button", { name })).toBeDisabled();
  await answer(page, { say: "drawn", changes: 1, parts: 1 });
  for (const name of ["Check", "Compare"]) await expect(page.getByRole("button", { name })).toBeEnabled();
});

test("Check: what isn't explained comes first, then each plain value with its reason", async ({ page }) => {
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: true, changes: [] });
  await page.getByRole("button", { name: "Check" }).click();
  await answer(page, {
    say: "checked",
    tied: 900,
    unexplained: [{ layer: "Chip", field: "left padding", value: "13", reason: "the code has space/3" }],
    plain: [{ layer: "Chip", field: "line's width", value: "1.5", reason: "border: 1.5px solid" }],
  });
  await expect(page.getByRole("status")).toContainText("900 values are tied");
  await expect(page.getByRole("listitem")).toHaveText(["Chip: left padding is 13, but the code has space/3", "Chip: line's width is 1.5. In code: border: 1.5px solid"]);
});

test("the buttons stay where they are when a message takes two lines", async ({ page }) => {
  await answer(page, { say: "drawn", changes: 1, parts: 1 });
  const at = async () => (await page.getByRole("button", { name: "Compare" }).boundingBox())!.y;
  const before = await at();
  await answer(page, { say: "checked", tied: 1206, unexplained: [], plain: Array(79).fill({ layer: "Chip", field: "gap", value: "1", reason: "gap: 1px" }) });
  await expect(page.getByRole("status")).toContainText("1206");
  expect(await at()).toBe(before);
});

test("Compare: the code's picture beside Figma's at the same size, one look at a time, from the keyboard too", async ({ page }) => {
  await answer(page, { say: "plan", project: "small 1.0.0", drawn: true, changes: [] });
  await page.getByRole("button", { name: "Compare" }).click();
  const looks = kit.components.flatMap((c: { name: string; variants: { picture: string; size: object }[] }) => c.variants.map((v) => ({ part: c.name, look: v.picture, picture: v.picture, code: v.size, figma: v.size, ok: true })));
  looks[1] = { ...looks[1], figma: null, ok: false };
  await answer(page, { say: "compared", looks });
  await expect(page.getByRole("status")).toContainText("1 of 36 differs");
  await expect.poll(() => asked(page)).toContain("look 0");
  // Figma's own picture of it, as big as the part.
  const png = readFileSync(`${KIT}/${looks[0].picture}`);
  await page.evaluate(([bytes, m]) => window.postMessage({ pluginMessage: { ...(m as object), png: new Uint8Array(bytes as number[]) } }, "*"), [[...png], { say: "look", at: 0, x: 0, y: 0, width: 100, height: 22, paper: "#ffffff" }] as const);
  const code = page.getByRole("img", { name: /in the code/ });
  const figma = page.getByRole("img", { name: /in Figma/ });
  await expect(code).toBeVisible();
  await expect(figma).toBeVisible();
  const box = async (name: string) => (await page.locator(`#${name}`).boundingBox())!;
  const [a, b] = [await box("code"), await box("figma")];
  expect([b.width, b.height]).toEqual([a.width, a.height]);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("2 of 36", { exact: true })).toBeVisible();
  await expect(page.locator("#sizes")).toContainText("not there");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("3 of 36", { exact: true })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("1 of 36", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back" })).toBeDisabled();
  // Nav, the widest, still fits the window.
  for (let i = 0; i < 35; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByText("36 of 36", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
