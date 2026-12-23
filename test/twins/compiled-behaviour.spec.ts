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

  test(`${framework}: a page's attributes can't replace what makes a part that part`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "own"));
    const moon = page.locator("[data-part='theme-switch']").first();
    for (const [name, value] of [["role", "switch"], ["type", "button"], ["aria-label", "Dark mode"], ["title", "a"]]) await expect(moon).toHaveAttribute(name!, value!);
    // Hidden from a screen reader unless the page says otherwise, as in React.
    await expect(page.locator("[data-part='lights']").first()).toHaveAttribute("aria-hidden", "false");
    await expect(page.locator("[data-part='nav']").first()).toHaveAttribute("id", "top");
    await expect(page.locator("[data-part='link']").filter({ hasText: "There" })).toHaveAttribute("href", "#there");
    await page.evaluate(() => window.drawn.set(0, { attributes: { role: "link", title: "b" } }));
    await expect(moon).toHaveAttribute("title", "b");
    await expect(moon).toHaveAttribute("role", "switch");
    await page.evaluate(() => window.drawn.set(0, { attributes: undefined }));
    await expect(moon).not.toHaveAttribute("title");
    await expect(moon).toHaveAttribute("role", "switch");
  });

  test(`${framework}: a part that turns into another element keeps the page's attributes`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "turns"));
    const [link, field] = ["link", "text-field"].map((part) => page.locator(`[data-part='${part}']`));
    await page.evaluate(() => {
      window.drawn.set(0, { tag: "button" });
      window.drawn.set(1, { multiline: true });
    });
    await expect(page.locator("button[data-part='link']")).toHaveText("There");
    await expect(link!).toHaveAttribute("title", "a");
    await expect(page.locator("textarea[data-part='text-field']")).toHaveAttribute("aria-label", "Yours");
    // And back, with something new said meanwhile.
    await page.evaluate(() => {
      window.drawn.set(0, { attributes: { title: "b" } });
      window.drawn.set(0, { tag: "a" });
      window.drawn.set(1, { multiline: false });
    });
    await expect(page.locator("a[data-part='link']")).toHaveAttribute("title", "b");
    await expect(link!).toHaveCount(1);
    await expect(field!).toHaveAttribute("aria-label", "Yours");
  });

  test(`${framework}: a part's own word comes back when the page takes its own away`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "turns"));
    const [link, field, lights] = ["link", "text-field", "lights"].map((part) => page.locator(`[data-part='${part}']`));
    await expect(link!).toHaveAttribute("href", "#mine");
    await expect(field!).toHaveAttribute("type", "email");
    await expect(lights!).toHaveAttribute("aria-hidden", "false");
    // Said again, and changed, before it goes: what comes back is the part's, not what the page said last.
    await page.evaluate(() => window.drawn.set(0, { attributes: { href: "#other" } }));
    await expect(link!).toHaveAttribute("href", "#other");
    await page.evaluate(() => [0, 1, 2].forEach((at) => window.drawn.set(at, { attributes: undefined })));
    await expect(link!).toHaveAttribute("href", "#own");
    await expect(field!).toHaveAttribute("type", "text");
    await expect(lights!).toHaveAttribute("aria-hidden", "true");
  });

  test(`${framework}: a list's items are its items to a screen reader, whatever the framework draws round them`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "list"));
    await expect(page.getByRole("list").first().getByRole("listitem")).toHaveText("Read the notes");
    await expect(page.locator("#root")).toMatchAriaSnapshot(`
      - list:
        - listitem: Read the notes
      - list:
        - listitem:
          - link "The reader"
    `);
  });

  test(`${framework}: a question's hint is followed when its name has spaces, and is its own`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "question-names"));
    const pickers = page.locator("[data-part='question-picker']");
    await expect(pickers).toHaveCount(6);
    const ids = await pickers.evaluateAll((all) => all.map((p) => [p.getAttribute("aria-describedby"), p.querySelector("[data-part='question-picker-hint']")!.id]));
    for (const [described, id] of ids) expect(described).toBe(id);
    expect(ids.every(([, id]) => id && !/\s/.test(id))).toBe(true);
    expect(new Set(ids.map(([, id]) => id)).size).toBe(6);
  });

  test(`${framework}: a field keeps the style a page gives it, beside its own`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "field-style"));
    const fields = page.locator("[data-part='text-field']");
    await expect(fields).toHaveCount(2);
    for (const field of await fields.all()) expect(await field.evaluate((e) => (e as HTMLElement).style.width)).toBe("123px");
    if (framework !== "Angular") expect(await fields.last().evaluate((e) => (e as HTMLElement).style.getPropertyValue("--field-max-lines"))).toBe("3");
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

    test(`${framework}: a status spins on while its note changes`, async ({ page }) => {
      await page.goto(compiledProbe(framework, "status"));
      await spun(page);
      const frames = await page.evaluate(async (s) => {
        const seen = new Set<string>();
        for (let i = 0; i < 40; i++) {
          window.drawn.set(0, { note: `${i}s` });
          await new Promise((done) => setTimeout(done, 50));
          seen.add(document.querySelector(s)!.textContent!);
        }
        return seen.size;
      }, star);
      await expect(page.locator("[data-part='status-note']")).toContainText("39s");
      expect(frames).toBeGreaterThan(3);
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

  test(`${framework}: what a visitor typed stays when something else about the field changes`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "fields"));
    const fields = page.locator("[data-part='text-field']");
    await expect(fields.nth(0)).toHaveValue("so far");
    await expect(fields.nth(1)).toHaveValue("so far");
    for (let i = 0; i < 3; i++) await fields.nth(i).fill("mine");
    await page.evaluate(() => {
      window.drawn.set(0, { className: "invalid" });
      window.drawn.set(1, { className: "invalid" });
      window.drawn.set(2, { describedBy: "error" });
    });
    await expect(fields.nth(0)).toHaveClass(/invalid/);
    await expect(fields.nth(1)).toHaveClass(/invalid/);
    await expect(page.locator("[data-part='question-picker']")).toHaveAttribute("aria-describedby", /error/);
    for (let i = 0; i < 3; i++) await expect(fields.nth(i)).toHaveValue("mine");
  });

  test(`${framework}: an attribute that is false or missing is off, one no longer given goes, and the part keeps its class`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(compiledProbe(framework, "attributes"));
    const field = page.locator("[data-part='text-field']");
    await expect(field).toHaveAttribute("title", "a");
    for (const off of ["disabled", "required", "readonly"]) await expect(field).not.toHaveAttribute(off);
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(field).toHaveClass(/tds-field/);
    await field.click();
    await page.evaluate(() => window.drawn.set(0, { attributes: { id: "now", disabled: true } }));
    await expect(field).toHaveAttribute("id", "now");
    await expect(field).toBeDisabled();
    await expect(field).not.toHaveAttribute("title");
    await page.evaluate(() => window.drawn.set(0, { attributes: undefined }));
    await expect(field).toBeEnabled();
    await expect(field).toHaveAttribute("data-part", "text-field");
    expect(errors).toEqual([]);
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

  test(`${framework}: a reading title keeps the place read to when only its class changes`, async ({ page }) => {
    await page.goto(compiledProbe(framework, "reading-tall"));
    const status = page.locator("[data-part='path-title-status']");
    await page.evaluate(() => window.scrollTo(0, 1000));
    await expect(status).toHaveText(/less — \d+%/);
    const said = await page.evaluate(async () => {
      const at = document.querySelector("[data-part='path-title-status']")!;
      const seen: string[] = [];
      new MutationObserver(() => seen.push(at.textContent!)).observe(at, { childList: true, characterData: true, subtree: true });
      window.drawn.set(0, { className: "mine" });
      await new Promise((done) => setTimeout(done, 300));
      return seen;
    });
    await expect(page.locator("[data-part='path-title']")).toHaveClass(/mine/);
    // Reading the page again may write the same words; the shell's name in between is what a reader would see flash.
    expect(said.filter((words) => !words.includes("less"))).toEqual([]);
  });
}
