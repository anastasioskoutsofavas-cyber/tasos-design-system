import { BASE } from "../address.js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const HOME = BASE;
const paper = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const cssVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test("wears the system's tokens and its font", async ({ page }) => {
  await page.goto(HOME);
  expect(await cssVar(page, "--color-action")).toBe("#1d7374");
  // The font is loaded and drawn, not only named: a face that failed to load would leave the system's fallback mono.
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((f) => f.family.replace(/"/g, "") === "JetBrains Mono" && f.weight === "400" && f.status === "loaded");
  });
  expect(loaded).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?JetBrains Mono"?,/);
});

test("dark from the first paint for a visitor who chose dark", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    // The theme the page has when <body> is first parsed, before anything in it can paint. DOMContentLoaded would be
    // too late: a deferred or module script also runs before it, after the body may have painted light.
    new MutationObserver((_, observer) => {
      if (!document.body) return;
      (window as unknown as { atBody?: string | null }).atBody = document.documentElement.getAttribute("data-theme");
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(HOME);
  expect(await page.evaluate(() => (window as unknown as { atBody?: string | null }).atBody)).toBe("dark");
  expect(await cssVar(page, "--color-paper")).toBe("#181818");
  expect(await paper(page)).toBe("rgb(24, 24, 24)");
});

test("light for a first visit, whatever the system prefers", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(HOME);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
  // The colour the page is painted, not how the stylesheet spells it (the build may shorten #ffffff to #fff).
  expect(await paper(page)).toBe("rgb(255, 255, 255)");
});

test("every request stays under its base path and succeeds", async ({ page, baseURL }) => {
  const bad: string[] = [];
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400 || u.origin !== new URL(baseURL!).origin || !u.pathname.startsWith(HOME)) bad.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(HOME);
  await page.evaluate(() => document.fonts.ready);
  expect(bad).toEqual([]);
});

test("has a title, one h1, a main landmark, and nothing axe can fault", async ({ page }) => {
  await page.goto(HOME);
  await expect(page).toHaveTitle("Tasos — ~/system");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("nothing axe can fault in dark mode either", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(HOME);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("looks like the portfolio: a window on its desk, prompts before headings, links in the action colour", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(HOME);
  const frame = await page.evaluate(() => {
    const y = getComputedStyle(document.body, "::after");
    return [y.position, y.top, y.borderTopLeftRadius, y.boxShadow.includes("rgb(236, 236, 236)")];
  });
  expect(frame).toEqual(["fixed", "16px", "10px", true]);
  const before = (selector: string) => page.locator(selector).first().evaluate((h) => getComputedStyle(h, "::before").content);
  expect(await before("h1")).toContain("~ %");
  expect(await before("h2#on-the-live-site")).toContain("~ %");
  expect(await before(".map h2")).toBe("none");
  await expect(page.locator("h1")).toHaveCSS("color", "rgb(29, 115, 116)");
  await expect(page.getByRole("link", { name: "one Storybook" })).toHaveCSS("color", "rgb(29, 115, 116)");
  // On a phone the window is the screen, as the portfolio's is.
  await page.setViewportSize({ width: 375, height: 700 });
  expect(await page.evaluate(() => getComputedStyle(document.body, "::after").top)).toBe("0px");
});

test("each level of the system has one colour: on the map, in the tree and on its pages", async ({ page }) => {
  const levels = { atoms: ["glyph", "rgb(135, 0, 255)"], molecules: ["chip", "rgb(61, 131, 49)"], organisms: ["nav", "rgb(139, 114, 5)"] };
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [level, [part, colour]] of Object.entries(levels)) {
    await page.goto(HOME);
    await expect(page.locator(`#map-${level}`)).toHaveCSS("color", colour);
    await expect(page.locator(`.map a[data-id="${part}"] [data-part="chip"]`)).toHaveCSS("color", colour);
    await page.goto(`${HOME}${part}/`);
    await expect(page.locator("h1")).toHaveCSS("color", colour);
    await expect(page.locator(`#tree-${level}`)).toHaveCSS("color", colour);
  }
  // A part on show keeps its own look: the page's prompts and colours stop at its box.
  await page.goto(`${HOME}window/`);
  for (const h of await page.locator(".live h2").all()) expect(await h.evaluate((x) => getComputedStyle(x, "::before").content)).toBe("none");
});

test("every page leads back to the portfolio, from its top bar and its footer", async ({ page }) => {
  for (const path of ["", "tokens/", "glyph/", "terminal/react/"]) {
    await page.goto(`${HOME}${path}`);
    await expect(page.locator("header").getByRole("link", { name: "portfolio", exact: true }), path).toHaveAttribute("href", "https://tasos.outboxed.net/");
    const foot = page.locator("footer");
    await expect(foot.getByRole("link", { name: "the site built from it" }), path).toHaveAttribute("href", "https://tasos.outboxed.net/");
    await expect(foot.getByRole("link", { name: "its style guide" }), path).toHaveAttribute("href", "https://tasos.outboxed.net/design-system/");
  }
});

test("the top bar fits, its sections whole and clear of the lights and the title, from a 320px phone up", async ({ page }) => {
  await page.goto(`${HOME}question-picker/angular/`);
  for (const width of [320, 375, 413, 414, 767, 768, 900, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    const at = await page.evaluate(() => {
      const box = (part: string) => document.querySelector(`header [data-part="${part}"]`)?.getBoundingClientRect();
      const [lights, title, links, moon] = ["lights", "path-title", "nav-links", "theme-switch"].map(box);
      const lines = new Set([...document.querySelectorAll("header [data-part='nav-link']")].map((a) => Math.round(a.getBoundingClientRect().top)));
      return { lights: lights?.right ?? 0, title: title && title.width > 0 ? [title.left, title.right] : null, links: [links!.left, links!.right], moon: moon!.right, lines: lines.size, page: document.documentElement.scrollWidth };
    });
    expect(at.page, `${width}`).toBe(width);
    expect(at.moon, `${width}`).toBeLessThanOrEqual(width);
    expect(at.lines, `${width}`).toBe(1);
    expect(at.lights, `${width}: the lights`).toBeLessThanOrEqual(at.links[0]);
    if (at.title) expect(at.title[1], `${width}: the title`).toBeLessThanOrEqual(at.links[0]);
  }
});

test("every link to a Storybook opens in a new tab and says so, and no other link does", async ({ page }) => {
  for (const path of ["", "tokens/", "glyph/", "terminal/react/", "status-line/svelte/"]) {
    await page.goto(`${HOME}${path}`);
    const links = await page.locator("header a, footer a, main a:not(.live *)").evaluateAll((all) =>
      (all as HTMLAnchorElement[]).map((a) => ({ to: a.pathname, book: a.pathname.includes("/storybook/"), tab: a.target === "_blank", said: /\(opens in a new tab\)$/.test(a.textContent!.trim()) })),
    );
    expect(links.filter((l) => l.book).length, path).toBeGreaterThanOrEqual(2);
    expect(links.filter((l) => l.tab !== l.book || l.said !== l.book), path).toEqual([]);
  }
  // Followed from the bar: the website stays where it was, in its own tab.
  const [book] = await Promise.all([page.waitForEvent("popup"), page.locator("header").getByRole("link", { name: /^storybook/ }).click()]);
  expect(new URL(book.url()).pathname).toBe(`${HOME}storybook/`);
  expect(new URL(page.url()).pathname).toBe(`${HOME}status-line/svelte/`);
});

const books = { React: "by hand", Astro: "by hand", Vue: "compiled", Svelte: "compiled", Angular: "compiled" };

test("the home links the front door and all five Storybooks", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.getByRole("link", { name: "one Storybook (opens in a new tab)" })).toHaveAttribute("href", `${HOME}storybook/`);
  for (const name of Object.keys(books)) {
    await expect(page.getByRole("link", { name: `${name} (opens in a new tab)`, exact: true })).toHaveAttribute("href", `${HOME}storybook/${name.toLowerCase()}/`);
  }
});

for (const name of Object.keys(books)) {
  test(`the ${name} Storybook draws a glyph, a diagram and a nav`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const story = (id: string) => page.goto(`${HOME}storybook/${name.toLowerCase()}/iframe.html?id=${id}&viewMode=story`);
    await story("atoms-glyph--done");
    await expect(page.locator("[data-part='glyph']")).toHaveText("✓");
    await story("organisms-diagram--lanes");
    await expect(page.locator("[data-part='diagram-box']")).toHaveCount(6);
    await story("organisms-nav--home");
    await expect(page.locator("[data-part='nav-link'][aria-current='page']")).toHaveText("notes:");
    expect(errors).toEqual([]);
  });
}

test("each Storybook asks for the newest page that draws its stories, so one kept for days isn't shown again", async ({ page }) => {
  await page.addInitScript(() => {
    const [send, sent] = [window.fetch, ((window as unknown as { sent: string[] }).sent = [] as string[])];
    window.fetch = (what, how) => {
      if (how?.cache) sent.push(`${what} ${how.cache}`);
      return send(what, how);
    };
  });
  for (const book of ["", ...Object.keys(books).map((name) => `${name.toLowerCase()}/`)]) {
    await page.goto(`${HOME}storybook/${book}`, { waitUntil: "commit" });
    await expect.poll(() => page.evaluate(() => (window as unknown as { sent: string[] }).sent), { message: book }).toContain("iframe.html no-cache");
  }
});

test("the front door lists the five Storybooks, and opens a story from each", async ({ page }) => {
  await page.goto(`${HOME}storybook/`);
  for (const [name, how] of Object.entries(books)) {
    await expect(page.getByRole("button", { name: `${name}, ${how}` })).toBeVisible();
  }
  for (const name of Object.keys(books)) {
    await page.goto(`${HOME}storybook/?path=/story/${name.toLowerCase()}_atoms-glyph--done`);
    const drawn = page.frameLocator(`iframe[src*="/storybook/${name.toLowerCase()}/iframe.html"]`);
    await expect(drawn.locator("[data-part='glyph']")).toHaveText("✓");
  }
});

test("the first Tab goes past the bar, and on a part's page past the tree, straight to the content", async ({ page, browserName }) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (const [path, first] of [["", "main h1"], ["tokens/", "main h1"], ["terminal/react/", "article h1"], ["glyph/", "article h1"]]) {
    await page.goto(`${HOME}${path}`);
    await page.keyboard.press(tab);
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip, path).toBeFocused();
    // Seen while it has the focus, and only then.
    await expect(skip, path).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    const place = page.locator("#content");
    await expect(place, path).toBeFocused();
    await expect(skip, path).not.toBeInViewport();
    expect(await place.locator("h1").count(), path).toBe(1);
    await expect(page.locator(first), path).toBeInViewport();
    // The next stop is in the content.
    await page.keyboard.press(tab);
    expect(await page.evaluate(() => document.querySelector("#content")!.contains(document.activeElement)), path).toBe(true);
  }
});

test("the first screen says which version it is, its licence, and where it is installed from", async ({ page }) => {
  const { version } = JSON.parse(readFileSync(new URL("../../packages/tokens/package.json", import.meta.url), "utf8"));
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto(HOME);
    const line = page.locator("main .release");
    await expect(line).toHaveText(`v${version} · MIT · from its GitHub release, not npm · how to install it`);
    await expect(line).toBeInViewport({ ratio: 1 });
    await expect(line.getByRole("link", { name: "how to install it" })).toHaveAttribute("href", "https://github.com/anastasioskoutsofavas-cyber/tasos-design-system#a-first-part-on-a-page");
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the framework switch and every list of links are tall enough for a thumb, and no two overlap", async ({ page }) => {
    for (const path of ["", "terminal/react/", "message/vue/", "tokens/"]) {
      await page.goto(`${HOME}${path}`);
      await page.locator("main details").evaluateAll((all) => all.forEach((x) => ((x as HTMLDetailsElement).open = true)));
      const boxes = await page.locator("main ul a:not(.live *, .map *), main summary, main .places a").evaluateAll((all) =>
        all.map((a) => ({ of: a.textContent!.trim(), ...(({ x, y, width, height }) => ({ x, y, width, height }))(a.getBoundingClientRect()) })),
      );
      expect(boxes.length, path).toBeGreaterThan(3);
      expect(boxes.filter((b) => b.height < 36).map((b) => `${path} ${b.of}: ${b.height}`)).toEqual([]);
      const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1).map((b) => `${path} ${a.of} / ${b.of}`));
      expect(over).toEqual([]);
    }
  });
});

test("an Astro story's docs show the part, not the tool that draws it", async ({ page }) => {
  for (const id of ["molecules-message", "organisms-footer"]) {
    await page.goto(`${HOME}storybook/astro/iframe.html?id=${id}--docs&viewMode=docs`);
    await expect(page.locator(".sbdocs-content h1")).toBeVisible();
    await expect(page.locator(".sbdocs-content [data-part]").first()).toBeVisible();
    await expect(page.locator(".sbdocs-content")).not.toContainText(/Setup controls|The component, by the name its cases are listed under/);
    await expect(page.locator(".docblock-argstable")).toHaveCount(0);
  }
});
