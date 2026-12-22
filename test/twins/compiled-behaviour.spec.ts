// What the compiled parts do, and what pictures can't show, in Vue, Svelte and Angular alike.
import { expect, test, type Page } from "@playwright/test";
import type {} from "../compiled/asked.js";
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

  test.describe(`${framework}, with motion`, () => {
    test.use({ reducedMotion: "no-preference" });
    const star = "[data-part='status-glyph']";
    const spun = (page: Page) =>
      page.waitForFunction((s) => document.querySelector(s)!.textContent !== "✶", star, { polling: "raf", timeout: 5000 });

    test(`${framework}: a status that stops spinning goes back to its star, and one that starts again spins`, async ({ page }) => {
      await page.goto(compiledProbe(framework, "status"));
      await spun(page);
      await page.evaluate(() => window.drawn.set(0, { spin: false }));
      await expect(page.locator(star)).toHaveText("✶");
      await expect(page.locator("[data-part='status']")).not.toHaveAttribute("data-spin");
      await page.waitForTimeout(500);
      await expect(page.locator(star)).toHaveText("✶");
      await page.evaluate(() => window.drawn.set(0, { spin: true }));
      await spun(page);
    });

    test(`${framework}: a status taken away stops its spinner`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(() => {
        const live = new Set<unknown>();
        const [set, clear] = [window.setInterval, window.clearInterval];
        Object.assign(window, {
          live,
          setInterval: (...of: Parameters<typeof set>) => {
            const id = set(...of);
            live.add(id);
            return id;
          },
          clearInterval: (id: number) => {
            live.delete(id);
            clear(id);
          },
        });
      });
      const live = () => page.evaluate(() => (window as unknown as { live: Set<unknown> }).live.size);
      await page.goto(compiledProbe(framework, "status"));
      await spun(page);
      expect(await live()).toBe(1);
      await page.evaluate(() => window.drawn.remove());
      await expect(page.locator(star)).toHaveCount(0);
      expect(await live()).toBe(0);
      expect(errors).toEqual([]);
    });
  });

  test(`${framework}: a list that grows is followed, and so are its hint and its question`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "question-picker"));
    const picker = page.locator("[data-part='question-picker']").first();
    await expect(picker.getByRole("radio")).toHaveCount(4);
    await page.evaluate(() =>
      window.drawn.set(0, {
        question: "Which?",
        hint: false,
        options: ["Apples", "Bread", "Cheese", "Dates"].map((label) => ({ label, value: label })),
      }),
    );
    await expect(picker.getByRole("radio")).toHaveCount(5);
    await expect(picker.locator("legend")).toHaveText("Which?");
    await expect(picker.locator("[data-part='question-picker-hint']")).toHaveCount(0);
    await expect(picker).not.toHaveAttribute("aria-describedby");
    // The new option answers to its letter.
    await picker.getByRole("radio").first().focus();
    await page.keyboard.press("d");
    await expect(picker.getByRole("radio", { name: "Dates" })).toBeChecked();
  });

  test(`${framework}: Enter is the browser's until the page listens for it`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "question-picker"));
    const heard = page.locator("[data-heard]");
    await page.evaluate(() => window.drawn.set(1, { onEnter: () => (document.querySelector("[data-heard]")!.textContent = "now") }));
    await page.locator("form").getByRole("radio").first().focus();
    await page.keyboard.press("Enter");
    await expect(heard).toHaveText("now");
  });

  test(`${framework}: a reading title follows a new path and shell`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "reading-tall"));
    const status = page.locator("[data-part='path-title-status']");
    await page.evaluate(() => window.scrollTo(0, 1000));
    await expect(status).toHaveText(/less — \d+%/);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      window.drawn.set(0, { path: "~/other", shell: "fish" });
    });
    await expect(page.locator("[data-part='path-title-path']")).toHaveText("~/other");
    await expect(status).toHaveText("— fish");
  });
}
