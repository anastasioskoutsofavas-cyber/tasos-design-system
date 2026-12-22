// What the compiled parts do, and what pictures can't show, in Vue, Svelte and Angular alike.
import { expect, test } from "@playwright/test";
import { compiledPages, compiledProbe } from "./helpers.js";

for (const [framework] of compiledPages) {
  test(`${framework}: a cursor given nothing blinks`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "cursor-default"));
    await expect(page.locator("[data-part='cursor']")).toHaveAttribute("data-blink", "");
  });

  test(`${framework}: words that look like markup or a template are shown as written`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "chip-marks"));
    const chip = page.locator("[data-part='chip']");
    expect(await chip.evaluate((e) => e.textContent)).toBe('<i> "<b>" & {{x}} {y}');
    await page.goto(compiledProbe(framework, "footer-words"));
    const command = page.locator("[data-part='footer-command']");
    expect(await command.evaluate((e) => e.textContent)).toBe("git clone notes # {{x}} <b>");
  });

  test(`${framework}: an item that acts tells the line's onAction, from a click or the keyboard`, async ({ page, browserName }) => {
    await page.goto(compiledProbe(framework, "status-line"));
    const button = page.getByRole("button", { name: "? to write to me" });
    await button.click();
    await expect(page.locator("[data-heard]")).toHaveText("write");
    // Safari's Tab skips buttons unless its setting says otherwise; focus it straight, then press as a keyboard does.
    await button.focus();
    await page.keyboard.press(browserName === "webkit" ? "Space" : "Enter");
    await expect(page.locator("[data-heard]")).toHaveText("write\nwrite");
  });
}
