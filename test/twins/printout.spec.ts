// A printed page, in both frameworks: what a screen reader meets, where each link goes, and a name that acts.
import { expect, test } from "@playwright/test";
import { astroPage, reactPage } from "./helpers.js";

for (const [framework, url, probe] of [
  ["React", reactPage, "http://localhost:4402/?probe=printout"],
  ["Astro", astroPage, "http://localhost:4403/printout/"],
] as const) {
  test(`${framework}: a log announces a printout's title and its line, and leaves the rest to be read`, async ({ page }) => {
    await page.goto(url("printout/lists"));
    const body = page.locator('[data-part="printout"] [aria-live="off"]');
    await expect(body).toContainText("A dash before each");
    await expect(body).not.toContainText("The lists");
    await expect(page.locator('[data-part="printout"]').getByRole("list")).toHaveCount(3);
    await expect(page.locator('[data-part="printout"]').getByRole("term")).toHaveText(["Kept", "Read"]);
  });

  test(`${framework}: each link goes where it says, and one that opens a new tab says so`, async ({ page }) => {
    await page.goto(url("printout/links"));
    const link = (name: string) => page.getByRole("link", { name, exact: true });
    await expect(link("The full page")).toHaveAttribute("href", "/garden/");
    await expect(link("The full page")).not.toHaveAttribute("target");
    await expect(link("The seed list (opens in a new tab)")).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link("The model on its own (opens in a new tab)")).toHaveAttribute("target", "_blank");
    await expect(link("The plan (PDF)")).toHaveAttribute("download");
  });

  test(`${framework}: a name picked tells the page which page it asks for`, async ({ page }) => {
    await page.goto(probe);
    const mine = page.locator("[data-mine]");
    await mine.getByRole("button", { name: "The shed" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-heard]")).toHaveText("The shed /shed/");
  });
}

test("React: links to pages here are the caller's, and a name with nothing to print it is a link to its page", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=printout");
  await expect(page.locator("[data-mine] a[data-given]")).toHaveText("The plans");
  await page.goto(reactPage("printout/picks"));
  await expect(page.getByRole("link", { name: "The shed" })).toHaveAttribute("href", "/shed/");
});

test("Astro: a name nobody takes goes to its page", async ({ page }) => {
  await page.goto("http://localhost:4403/printout/");
  await page.locator("[data-left]").getByRole("button", { name: "The shed" }).click();
  await expect(page).toHaveURL("http://localhost:4403/shed/");
});

test("Astro: a name whose address would run a script runs nothing and goes nowhere", async ({ page }) => {
  await page.goto("http://localhost:4403/printout/");
  await page.locator("[data-hostile]").getByRole("button", { name: "The trap" }).click();
  await page.evaluate(() => new Promise((r) => setTimeout(r, 100)));
  expect([page.url(), await page.title()]).toEqual(["http://localhost:4403/printout/", "A printout, in Astro"]);
});
