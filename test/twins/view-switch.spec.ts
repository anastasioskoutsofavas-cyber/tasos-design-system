// A view switch presses the view chosen and lifts the others, by the pointer or the keyboard, and tells the page: React
// through its onChange (the page keeps the view), Astro through the tds:view event. Two switches keep to themselves,
// and with Astro's client router a switch on the page swapped in works too.
import { expect, test, type Page } from "@playwright/test";
import { compiledPages, compiledProbe } from "./helpers.js";

const switches: Record<string, string> = {
  React: "http://localhost:4402/?probe=view-switch",
  Astro: "http://localhost:4403/views/",
  ...Object.fromEntries(compiledPages.map(([framework]) => [framework, compiledProbe(framework, "view-switch")])),
};

const group = (page: Page, name: string) => page.getByRole("group", { name });
const pressed = (page: Page, name: string) =>
  group(page, name).locator("[aria-pressed='true']").evaluateAll((views) => views.map((v) => v.textContent));
const heard = (page: Page) => page.locator("[data-heard]").evaluate((e) => e.textContent ?? "");
// React's page mounts its switches after the load event, so nothing reads or types before they are there.
const open = async (page: Page, url: string) => {
  await page.goto(url);
  await expect(group(page, "View")).toBeVisible();
};

for (const [framework, url] of Object.entries(switches)) {
  test(`${framework}: a click presses the view and tells the page`, async ({ page }) => {
    await open(page, url);
    expect(await pressed(page, "View")).toEqual(["List"]);
    if (framework === "Astro") await page.evaluate(() => (window as unknown as { attachAgain: () => void }).attachAgain());
    await group(page, "View").getByRole("button", { name: "Grid" }).click();
    await expect.poll(() => pressed(page, "View")).toEqual(["Grid"]);
    await expect(group(page, "View").getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "false");
    expect(await heard(page)).toBe("View grid");
  });

  test(`${framework}: the keyboard presses a view`, async ({ page, browserName }) => {
    // Safari's Tab skips buttons unless its setting says otherwise; Option-Tab reaches them.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await open(page, url);
    await page.keyboard.press(tab);
    await page.keyboard.press(tab);
    await expect(group(page, "View").getByRole("button", { name: "Grid" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect.poll(() => pressed(page, "View")).toEqual(["Grid"]);
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press("Enter");
    await expect.poll(() => pressed(page, "View")).toEqual(["List"]);
    expect(await heard(page)).toBe("View grid\nView list");
  });

  test(`${framework}: two switches keep to themselves`, async ({ page }) => {
    await open(page, url);
    await group(page, "Range").getByRole("button", { name: "Week" }).click();
    await expect.poll(() => pressed(page, "Range")).toEqual(["Week"]);
    expect(await pressed(page, "View")).toEqual(["List"]);
    expect(await heard(page)).toBe("Range week");
  });
}

test("Astro: a switch the router brings works", async ({ page }) => {
  await page.goto("http://localhost:4403/router/one/");
  // The first page has a switch too, so the switch's script has run already: only the router's page-load event can
  // attach the one the second page brings.
  await group(page, "View").waitFor();
  const landed = page.evaluate(
    () => new Promise((done) => document.addEventListener("astro:page-load", done, { once: true })),
  );
  await page.getByRole("link", { name: "The second page" }).click();
  await landed;
  await expect(page).toHaveTitle(/Page two/);
  await group(page, "View").getByRole("button", { name: "Grid" }).click();
  await expect.poll(() => pressed(page, "View")).toEqual(["Grid"]);
});
