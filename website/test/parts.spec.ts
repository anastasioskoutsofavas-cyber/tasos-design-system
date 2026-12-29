// A part's page in each framework: the real part, from the code the page shows, and no framework where nothing needs one.
import { BASE } from "../address.js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const HOME = BASE;
/** The parts as the build made their pages (src/examples.ts). */
const made: { part: string; frameworks: string[]; interactive: boolean; alone: boolean }[] = JSON.parse(readFileSync(new URL("../src/examples/made.json", import.meta.url), "utf8"));
const FIVE = made[0].frameworks;
const every = made.map((x) => x.part);
const interactive = made.filter((x) => x.interactive).map((x) => x.part);
const still = every.filter((part) => !interactive.includes(part));
const alone = (part: string) => made.find((x) => x.part === part)!.alone;
const address = (part: string, framework: string) => `${HOME}${part}/${framework === "astro" ? "" : `${framework}/`}`;
const has = (part: string) => made.find((x) => x.part === part)!.frameworks;
const live = (page: Page) => page.locator(".live").first();

/** What goes wrong on a page while it is opened. */
function trouble(page: Page) {
  const found: string[] = [];
  page.on("pageerror", (e) => found.push(e.message));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && found.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && found.push(`${r.status()} ${r.url()}`));
  return found;
}

for (const framework of FIVE) {
  test(`every part's page in ${framework} draws it, with nothing wrong and nothing off the side of a phone`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 375, height: 667 });
    const found = trouble(page);
    for (const part of every.filter((p) => has(p).includes(framework))) {
      await page.goto(address(part, framework));
      await expect(page.locator("h1"), part).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Framework" }).locator("[aria-current=page]"), part).toHaveText(framework, { ignoreCase: true });
      if (part !== "window") {
        const drawn = page.locator(".live");
        for (let i = 0; i < (await drawn.count()); i++) await expect(drawn.nth(i).locator(`[data-part="${part}"]`).first(), `${part} ${i}`).toBeAttached();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), part).toBe(375);
      expect(found.splice(0), part).toEqual([]);
    }
  });
}

test("a part that doesn't change sends no framework, in any of the five", async ({ request }) => {
  for (const part of still) {
    for (const framework of has(part)) {
      const html = await (await request.get(address(part, framework))).text();
      expect(html, `${part} ${framework}`).not.toContain("<astro-island");
    }
  }
  for (const part of interactive.filter((x) => !alone(x)))
    for (const framework of has(part).filter((f) => f !== "astro")) expect(await (await request.get(address(part, framework))).text(), `${part} ${framework}`).toContain("<astro-island");
});

for (const framework of FIVE) {
  test(`what moves, moves: ${framework}`, async ({ page }) => {
    await page.goto(address("theme-switch", framework));
    const moon = live(page).getByRole("switch");
    await expect(async () => {
      await moon.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 300 });
    }).toPass();
    await page.goto(address("view-switch", framework));
    const grid = live(page).getByRole("button", { name: "Grid" });
    await expect(async () => {
      await grid.click();
      await expect(grid).toHaveAttribute("aria-pressed", "true", { timeout: 300 });
    }).toPass();
    await page.goto(address("question-picker", framework));
    await expect(async () => {
      await live(page).getByRole("radio").first().focus();
      await page.keyboard.press("b");
      await expect(live(page).getByRole("radio").nth(1)).toBeChecked({ timeout: 300 });
    }).toPass();
    // A choice in one example is that example's alone.
    await expect(page.locator(".live").nth(1).getByRole("radio").nth(1)).toBeVisible();
  });
}

for (const framework of FIVE) {
  test(`every example wakes, and using them all at once goes wrong nowhere: ${framework}`, async ({ page }) => {
    test.setTimeout(90_000);
    const found = trouble(page);
    for (const part of interactive.filter((x) => !alone(x) && has(x).includes(framework))) {
      await page.goto(address(part, framework));
      const all = page.locator(".live");
      for (let i = 0; i < (await all.count()); i++) await all.nth(i).scrollIntoViewIfNeeded();
      await expect(page.locator("astro-island[ssr]"), part).toHaveCount(0);
      for (let i = 0; i < (await all.count()); i++) {
        const one = all.nth(i);
        const switches = one.locator('[data-part="view-switch"] button');
        for (let b = 0; b < (await switches.count()); b++) {
          await switches.nth(b).click();
          await expect(switches.nth(b), `${part} ${i}`).toHaveAttribute("aria-pressed", "true");
        }
        const answers = one.getByRole("radio");
        for (let a = 0; a < (await answers.count()); a++) {
          await answers.nth(a).focus();
          await page.keyboard.press(String.fromCharCode(97 + a));
          await expect(answers.nth(a), `${part} ${i}`).toBeChecked();
        }
        const moon = one.getByRole("switch");
        if (await moon.count()) {
          const before = await page.locator("html").getAttribute("data-theme");
          await moon.click();
          await expect(page.locator("html"), `${part} ${i}`).toHaveAttribute("data-theme", before === "dark" ? "light" : "dark");
        }
      }
      expect(found.splice(0), part).toEqual([]);
    }
  });

  test(`a status that works, turns: ${framework}`, async ({ page }) => {
    await page.goto(address("status", framework));
    const working = page.locator("section", { has: page.getByRole("heading", { name: "Working" }) }).locator(".live");
    await working.scrollIntoViewIfNeeded();
    const seen = new Set<string>();
    await expect.poll(async () => seen.add(await working.innerHTML()).size).toBeGreaterThan(2);
  });
}

for (const framework of ["astro", "react"]) {
  test(`every terminal that takes a line answers it once: ${framework}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address("terminal", framework));
    const all = page.locator(".live");
    for (let i = 0; i < (await all.count()); i++) {
      const field = all.nth(i).locator("textarea");
      if (!(await field.count())) continue;
      await field.scrollIntoViewIfNeeded();
      await expect(page.locator(".live").nth(i).locator("astro-island[ssr]")).toHaveCount(0);
      await field.fill("hello");
      await field.press("Enter");
      await expect(all.nth(i).getByText("You said hello."), String(i)).toHaveCount(1);
    }
  });

  test(`a portrait is drawn, and follows the pointer: ${framework}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address("word-portrait", framework));
    const canvas = live(page).locator("canvas");
    await expect(canvas).toBeVisible();
    const box = (await canvas.boundingBox())!;
    await page.waitForTimeout(2500);
    const rest = await canvas.screenshot();
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.move(box.x + 90, box.y + 90, { steps: 5 });
    await expect.poll(async () => (await canvas.screenshot()).equals(rest)).toBe(false);
  });
}

test("the tree is folded on a phone and open at the side, before the page itself", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(address("glyph", "vue"));
  const tree = page.getByRole("navigation", { name: "The system" });
  await expect(tree.getByRole("link", { name: "Cursor" })).toBeHidden();
  await tree.getByText("~/system").click();
  await expect(tree.getByRole("link", { name: "Cursor" })).toHaveAttribute("href", `${HOME}cursor/vue/`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(address("glyph", "vue"));
  await expect(tree.getByRole("link", { name: "Cursor" })).toBeVisible();
  expect((await tree.boundingBox())!.x).toBeLessThan((await page.locator("h1").boundingBox())!.x);
});

for (const framework of ["astro", "react"]) {
  test(`a terminal answers and a window keeps to its frame: ${framework}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(address("terminal", framework));
    const field = live(page).locator("textarea");
    await expect(async () => {
      await field.fill("hello");
      await field.press("Enter");
      await expect(live(page)).toContainText("You said hello.", { timeout: 500 });
    }).toPass();

    await page.goto(address("window", framework));
    const frame = page.locator("iframe").first();
    await frame.scrollIntoViewIfNeeded();
    const win = page.frameLocator("iframe").first().locator('[data-part="window"]');
    await expect(win).toBeVisible();
    const [from, room] = [(await win.boundingBox())!, (await frame.boundingBox())!];
    await expect(async () => {
      await page.mouse.move(from.x + from.width / 2, from.y + 12);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2 - 60, from.y - 30, { steps: 5 });
      await page.mouse.up();
      expect((await win.boundingBox())!.x).toBeLessThan(from.x);
    }).toPass();
    await win.locator('[data-light="zoom"]').click();
    await expect(async () => {
      const full = (await win.boundingBox())!;
      expect(full.width).toBeGreaterThan(room.width - 40);
      expect(full.x).toBeGreaterThanOrEqual(room.x);
      expect(full.x + full.width).toBeLessThanOrEqual(room.x + room.width + 1);
    }).toPass();
  });
}

test("the code is set in the site's own type, and a field in it has a name", async ({ page }) => {
  for (const framework of FIVE) {
    await page.goto(address("text-field", framework));
    await expect(page.locator(".example pre code").first()).toHaveCSS("font-family", /^"?JetBrains Mono/);
    await expect(page.locator(".example pre code").first()).toContainText("aria-label");
    await expect(live(page).getByRole("textbox", { name: "Notes" })).toBeVisible();
  }
});

test("a framework with no version says so, and is no link", async ({ page }) => {
  await page.goto(address("window", "react"));
  const switches = page.getByRole("navigation", { name: "Framework" });
  await expect(switches.getByRole("link")).toHaveText(["Astro", "React"]);
  await expect(switches).toContainText("Vue has none");
});

test("every version of an example is the same picture", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const part of ["glyph", "message", "nav", "question-picker", "work-list", "diagram", "footer"]) {
    const pictures: Buffer[] = [];
    for (const framework of FIVE) {
      await page.goto(address(part, framework), { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      pictures.push(await live(page).screenshot());
    }
    pictures.forEach((picture, i) => expect(picture.equals(pictures[0]), `${part} in ${FIVE[i]}`).toBe(true));
  }
});

for (const theme of ["light", "dark"]) {
  test(`axe finds nothing on any part's page, ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme);
    const bad: string[] = [];
    // A closed window's tab is called "Open Notes" and shows "Notes" under its icon; the example's icon is a letter, which
    // axe reads as part of the word.
    const letter = (v: { id: string; nodes: { html: string }[] }) => v.id === "label-content-name-mismatch" && v.nodes.every((n) => n.html.includes('data-part="window-tab"'));
    for (const part of every) {
      await page.goto(address(part, "astro"));
      // Several examples of a nav, or of a terminal, are several landmarks of one name; a page of a site has one.
      bad.push(...(await new AxeBuilder({ page }).disableRules(["landmark-unique"]).analyze()).violations.filter((v) => !letter(v)).map((v) => `${part} ${v.id}: ${v.nodes[0].html.slice(0, 160)}`));
    }
    expect(bad).toEqual([]);
  });
}

test("a part's page says what the part takes, and where its code and its stories are, before the examples", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(address("message", "vue"));
  const takes = page.getByRole("region", { name: "What it takes" });
  await expect(takes.locator("dt")).toHaveText([/^tone/, /^tag/, /^default slot/]);
  await expect(takes).toContainText("The dot's colour. Unset, the dot takes the tone set around it, or the ink.");
  const places = page.locator(".places");
  await expect(places).toBeInViewport({ ratio: 1 });
  await expect(places.getByRole("link", { name: "what it takes" })).toHaveAttribute("href", "#takes");
  await expect(places.getByRole("link", { name: "source" })).toHaveAttribute("href", /\/packages\/mitosis\/src\/Message\.lite\.tsx$/);
  await expect(places.getByRole("link", { name: "storybook (opens in a new tab)" })).toHaveAttribute("href", `${HOME}storybook/vue/?path=/docs/molecules-message--docs`);
  // The longest list keeps to its column on a phone.
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(address("terminal", "react"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await places.getByRole("link", { name: "what it takes" }).click();
  await expect(takes.getByRole("heading")).toBeInViewport();
});

test("before the first one, the page has the command that installs the framework's packages", async ({ page }) => {
  for (const framework of FIVE) {
    await page.goto(address("message", framework));
    await page.getByText("Before the first one").click();
    await expect(page.locator(".setup pre").first()).toBeVisible();
    await expect(page.locator(".setup pre").first()).toHaveText(new RegExp(`^npm install [\\s\\S]*tasos-tokens-[\\s\\S]*tasos-${framework}-[\\d.]+\\.tgz$`));
  }
});
