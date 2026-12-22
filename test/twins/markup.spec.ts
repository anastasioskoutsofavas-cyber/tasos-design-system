// The markup sites find the parts by, the same in every framework: the lights as three <i> in a span screen readers
// skip, the cursor skipped too, a key as a <kbd>, a link as an <a>, and a message's dot, a result's hook, a
// status's star, an input box's ❯ and the dots of a status line drawn but not read.
import { expect, test } from "@playwright/test";
import { astroPage, compiledPages, reactPage } from "./helpers.js";

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const) {
  test(`${framework}: the lights are three <i> in a span screen readers skip`, async ({ page }) => {
    await page.goto(url("lights/light"));
    await expect(page.locator("span[data-part='lights'][aria-hidden='true'] > i")).toHaveCount(3);
  });

  test(`${framework}: the cursor is skipped by screen readers`, async ({ page }) => {
    await page.goto(url("cursor/still"));
    await expect(page.locator("span[data-part='cursor']")).toHaveAttribute("aria-hidden", "true");
  });

  test(`${framework}: a key is a <kbd> holding its name`, async ({ page }) => {
    await page.goto(url("key/esc"));
    await expect(page.locator("kbd[data-part='key']")).toHaveText("Esc");
  });

  test(`${framework}: an option's label holds one control, its radio, and the own words' field sits beside it`, async ({ page }) => {
    await page.goto(url("question-picker/other"));
    const options = page.locator("[data-part='question-picker-option']");
    const labels = await options.evaluateAll((all) => all.map((o) => [...o.querySelectorAll("label")].map((l) => l.querySelectorAll("input").length)));
    expect(new Set(labels.map(String))).toEqual(new Set(["1"]));
    const last = options.last();
    await expect(last.locator("label input[type='radio']")).toHaveCount(1);
    await expect(last.locator("[data-part='question-picker-other'] input")).toHaveCount(1);
    // A radio is read by its own option's words, not by what is typed beside it too.
    await last.locator("[data-part='question-picker-other'] input").fill("typed beside it");
    await expect(last.getByRole("radio")).not.toHaveAccessibleName(/typed beside it/);
  });

  test(`${framework}: a link is an <a> going where it says`, async ({ page }) => {
    await page.goto(url("link/plain"));
    await expect(page.locator("a[data-part='link']")).toHaveAttribute("href", "#notes");
    await expect(page.locator("a[data-part='link']")).toHaveText("Read the notes");
  });

  test(`${framework}: a message's dot and a result's hook are drawn, and not read`, async ({ page }) => {
    await page.goto(url("message/plain"));
    const message = page.locator("div[data-part='message']");
    expect(await message.evaluate((e) => getComputedStyle(e, "::before").content)).toContain("●");
    await expect(message).toMatchAriaSnapshot("- text: Built the booking engine, then its tests.");
    await page.goto(url("result/plain"));
    const result = page.locator("p[data-part='result']");
    expect(await result.evaluate((e) => getComputedStyle(e, "::before").content)).toContain("└");
    await expect(result).toMatchAriaSnapshot("- paragraph: Three pages printed below.");
  });

  test(`${framework}: a status's star is drawn and not read, its word and its note are`, async ({ page }) => {
    await page.goto(url("status/noted"));
    const status = page.locator("p[data-part='status']");
    await expect(status.locator("[data-part='status-glyph']")).toHaveAttribute("aria-hidden", "true");
    await expect(status).toMatchAriaSnapshot("- paragraph: Building… (esc to stop)");
  });

  const inputBox =
    `${framework}: an input box draws ❯, which screen readers skip, and its suggestion is hidden from them`;
  test(inputBox, async ({ page }) => {
    await page.goto(url("input-box/suggestion"));
    const box = page.locator("form[data-part='input-box']");
    expect(await box.evaluate((e) => getComputedStyle(e, "::before").content)).toContain("❯");
    const place = box.locator("> span[data-part='input-box-place']");
    await expect(place.locator("[data-part='text-field']")).toHaveCount(1);
    await expect(place.locator("> span[data-part='input-box-suggestion']")).toHaveAttribute("aria-hidden", "true");
    await expect(box).toMatchAriaSnapshot("- textbox");
  });

  test(`${framework}: an input box fills the width it is given, as in the Terminal`, async ({ page }) => {
    await page.goto(url("input-box/suggestion"));
    // The frame's width, less its 8px of room on either side.
    const frame = (await page.locator("[data-case]").boundingBox())!.width - 16;
    const box = (await page.locator("form[data-part='input-box']").boundingBox())!.width;
    expect(box).toBeCloseTo(frame, 1);
    expect(box).toBeGreaterThan(400);
  });

  const statusLine = `${framework}: a status line is a list its label names, and the dots between items are skipped`;
  test(statusLine, async ({ page }) => {
    await page.goto(url("status-line/plain"));
    const line = page.locator("ul[data-part='status-line']");
    expect(await line.locator("li").nth(1).evaluate((e) => getComputedStyle(e, "::before").content)).toContain("·");
    await expect(line).toMatchAriaSnapshot(`
      - list "Status":
        - listitem: "drafts kept"
        - listitem: "~/notes"
        - listitem: "all checks passed"
        - listitem: "? for help"
    `);
  });

  test(`${framework}: an item that acts is the Link atom drawn as a button, naming its action`, async ({ page }) => {
    await page.goto(url("status-line/action"));
    const line = page.locator("ul[data-part='status-line']");
    const button = line.locator("li > button[data-part='link']");
    await expect(button).toHaveAttribute("type", "button");
    await expect(button).toHaveAttribute("data-action", "write");
    await expect(line).toMatchAriaSnapshot(`
      - list "Status":
        - listitem: "~/notes"
        - listitem:
          - button "? to write to me"
    `);
  });

  test(`${framework}: an external item opens in a new tab, safely`, async ({ page }) => {
    await page.goto(url("status-line/link"));
    const link = page.locator("ul[data-part='status-line'] > li a[data-part='link']");
    await expect(link).toHaveAttribute("href", "https://example.com/source");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  test(`${framework}: a title bar's title sits in its middle, and a long one gives way`, async ({ page }) => {
    await page.goto(url("title-bar/plain"));
    const bar = page.locator("div[data-part='title-bar']");
    const title = bar.locator("[data-part='title-bar-title']");
    const [b, t] = [(await bar.boundingBox())!, (await title.boundingBox())!];
    expect(Math.abs(b.x + b.width / 2 - (t.x + t.width / 2))).toBeLessThanOrEqual(1);
    await expect(page.getByRole("heading")).toHaveCount(0);
    // A long title stops its room (5rem, 80px) short of the bar's end, and its words run on under an ellipsis.
    await page.goto(url("title-bar/long"));
    const long = (await title.boundingBox())!;
    const bar2 = (await bar.boundingBox())!;
    expect(await title.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    expect(Math.abs(long.x + long.width - (bar2.x + bar2.width - 80))).toBeLessThanOrEqual(1);
    await page.goto(url("title-bar/heading"));
    await expect(page.getByRole("heading", { level: 3, name: "How a draft is kept" })).toBeVisible();
  });

  test(`${framework}: a work item's number and symbol are for the eye; its name links; its types are written out`, async ({ page }) => {
    await page.goto(url("work-item/row"));
    const item = page.locator("ul[role='list'] li[data-part='work-item']");
    await expect(item).toHaveAttribute("data-kind", "product");
    await expect(item).toMatchAriaSnapshot(`
      - listitem:
        - link "notes.example":
          - /url: "#notes"
        - paragraph: product website Notes, drafts and a reading list
    `);
  });

  test(`${framework}: a work card is square, and the whole card opens the item`, async ({ page }) => {
    await page.goto(url("work-item/card"));
    const card = page.locator("[data-work-view='cards'] li[data-part='work-item']");
    const box = (await card.boundingBox())!;
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(1);
    // Near the card's foot, far from its name.
    await page.mouse.click(box.x + 4, box.y + box.height - 4);
    await expect(page).toHaveURL(/#notes$/);
    // A long unbroken name, at a phone's column width, breaks inside the card, and the card stays square.
    await page.goto(url("work-item/card-long-name"));
    const long = (await card.boundingBox())!;
    expect(Math.abs(long.width - long.height)).toBeLessThanOrEqual(1);
    const name = page.locator("[data-part='work-item-name']");
    // In a card the name is a block (the card lays its parts out in a column): its lines are its height over its line's.
    const lines = await name.evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
    expect(Math.round(lines)).toBe(2);
  });

  test(`${framework}: a chip's kind is read with its name, and isn't drawn`, async ({ page }) => {
    await page.goto(url("chip/step"));
    await expect(page.locator("span[data-part='chip'][data-fill='step']")).toHaveText("Agent Drafts the reply");
    const kind = await page.locator("[data-part='chip-kind']").boundingBox();
    expect([kind?.width, kind?.height]).toEqual([1, 1]);
  });

  test(`${framework}: a flow is a list of chips, its arrows drawn and not read`, async ({ page }) => {
    await page.goto(url("flow/flow"));
    await expect(page.locator("ol[data-part='flow'][data-join='flow']")).toMatchAriaSnapshot(`
      - list:
        - listitem: Agent Reads the note
        - listitem: Check Checks the facts
        - listitem: Tool Files it
    `);
    await expect(page.locator("[data-part='flow'] > li [data-part='chip']")).toHaveCount(3);
  });

  test(`${framework}: tags are a list, one item a tag`, async ({ page }) => {
    await page.goto(url("tags/plain"));
    await expect(page.locator("ul[data-part='tags']")).toMatchAriaSnapshot(`
      - list:
        - listitem: Editor
        - listitem: Mail
        - listitem: Sheet
    `);
  });

  test(`${framework}: the key names each mark, and screen readers skip the marks`, async ({ page }) => {
    await page.goto(url("legend/all"));
    await expect(page.locator("ul[data-part='legend']")).toMatchAriaSnapshot(`
      - list "Key":
        - listitem: A step
        - listitem: A person
        - listitem: The check
        - listitem: What it makes
        - listitem: Tool Where it happens
        - listitem: The flow
        - listitem: Logged
        - listitem: Both ways
    `);
    const marks = page.locator("[data-part='legend-swatch'], [data-part='legend-line']");
    await expect(marks).toHaveCount(7);
    await expect(page.locator("[data-part='legend-swatch'][aria-hidden='true'], [data-part='legend-line'][aria-hidden='true']")).toHaveCount(7);
    await expect(page.locator("[data-part='legend-tag']")).toHaveText("Tool");
  });

  test(`${framework}: a result keeps no margin of its own, as a line of the Terminal`, async ({ page }) => {
    await page.goto(url("result/plain"));
    const margins = await page.locator("p[data-part='result']").evaluate((e) => getComputedStyle(e).margin);
    expect(margins).toBe("0px");
  });

  test(`${framework}: a question's hint keeps its space on a page that resets paragraph margins`, async ({ page }) => {
    await page.goto(url("question-picker/plain"));
    // Measured in the page's own font: a fallback font sets the words a pixel higher or lower.
    await page.evaluate(() => document.fonts.ready);
    // How far the hint's words sit under the options: a page's reset of paragraph margins must not move them.
    const below = () =>
      page.locator("[data-part='question-picker']").evaluate((picker) => {
        const options = picker.querySelector("[data-part='question-picker-options']")!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(picker.querySelector("[data-part='question-picker-hint']")!);
        return range.getBoundingClientRect().top - options.bottom;
      });
    const own = await below();
    await page.addStyleTag({ content: "p, ul { margin: 0; }" });
    expect(await below()).toBeCloseTo(own, 1);
  });

  test(`${framework}: a footer is its command, then its status line, and its prompt is drawn, not read`, async ({ page }) => {
    await page.goto(url("footer/full"));
    const footer = page.locator("footer[data-part='footer']");
    await expect(footer.locator(":scope > p")).toHaveCount(2);
    const command = footer.locator(":scope > p:first-child[data-part='footer-command']");
    await expect(command).toHaveText("git clone code.example/notes # the code");
    await expect(command.locator(":scope > span[data-part='footer-comment']")).toHaveText("# the code");
    expect(await command.evaluate((e) => getComputedStyle(e, "::before").content)).toContain("❯");
    await expect(command).toMatchAriaSnapshot(`
      - paragraph:
        - text: git clone
        - link "code.example/notes"
        - text: "# the code"
    `);
    const status = footer.locator(":scope > p:last-child[data-part='footer-status']");
    await expect(status).toHaveText("© 2026 A. Writer · Profile · Notes");
  });

  test(`${framework}: with no command, the footer is its status line`, async ({ page }) => {
    await page.goto(url("footer/status-only"));
    const footer = page.locator("footer[data-part='footer']");
    await expect(footer.locator(":scope > p")).toHaveCount(1);
    await expect(footer.locator(":scope > p")).toHaveAttribute("data-part", "footer-status");
    const prompts = await footer
      .locator("*")
      .evaluateAll((all) => all.filter((e) => getComputedStyle(e, "::before").content.includes("❯")).length);
    expect(prompts).toBe(0);
  });

  test(`${framework}: the room under a footer grows with --footer-room`, async ({ page }) => {
    const padding = async (id: string) => {
      await page.goto(url(id));
      return page.locator("footer[data-part='footer']").evaluate((e) => {
        const style = getComputedStyle(e);
        return [style.paddingTop, style.paddingBottom];
      });
    };
    expect(await padding("footer/full")).toEqual(["32px", "64px"]);
    expect(await padding("footer/room")).toEqual(["32px", "136px"]);
  });

  test(`${framework}: the nav names its sections, and marks where you are`, async ({ page }) => {
    await page.goto(url("nav/home"));
    const nav = page.locator("header[data-part='nav']").getByRole("navigation", { name: "Main" });
    const links = nav.getByRole("link");
    await expect(links).toHaveText(["notes:", "Work", "About", "Index"]);
    await expect(links.first()).toHaveAttribute("aria-current", "page");
    await expect(nav.locator("[aria-current]")).toHaveCount(1);
    await expect(page.locator("header[data-part='nav'] [data-part='title-bar'] [data-part='path-title']")).toHaveText("~ — zsh");
    await expect(page.locator("header[data-part='nav']").getByRole("switch", { name: "Dark mode" })).toBeVisible();
  });

  test(`${framework}: the nav's dark mode switch turns the page dark`, async ({ page }) => {
    await page.goto(url("nav/home"));
    const moon = page.locator("header[data-part='nav']").getByRole("switch", { name: "Dark mode" });
    await expect(moon).toHaveAttribute("aria-checked", "false");
    await moon.click();
    await expect(moon).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test(`${framework}: a page inside a section marks it true`, async ({ page }) => {
    await page.goto(url("nav/inside"));
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Work" })).toHaveAttribute("aria-current", "true");
    await expect(nav.locator("[aria-current]")).toHaveCount(1);
  });

  test(`${framework}: on a page in no section, no link is current`, async ({ page }) => {
    await page.goto(url("nav/nothing-current"));
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveCount(4);
    await expect(nav.locator("[aria-current]")).toHaveCount(0);
  });

  test.describe(`${framework} on a touch screen`, () => {
    test.use({ hasTouch: true, isMobile: true });

    const title = "a question's own words hold one line inside their underline, whatever a page's box sizing";
    test(`${framework}: ${title}`, async ({ page }) => {
      await page.goto(url("question-picker/other"));
      expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
      // The most common reset on the web: every box sized by its border.
      await page.addStyleTag({ content: "*, *::before, *::after { box-sizing: border-box; }" });
      const inside = await page.locator("[data-part='question-picker-other']").evaluate((e) => e.clientHeight);
      const line = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--type-body-line")),
      );
      expect(inside).toBe(line);
    });
  });
}

test("React: a command given as null, false or an empty string draws no prompt line", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=footer-no-command");
  const footers = page.locator("footer[data-part='footer']");
  await expect(footers).toHaveCount(3);
  await expect(page.locator("[data-part='footer-command']")).toHaveCount(0);
  for (const footer of await footers.all()) await expect(footer.locator("p")).toHaveCount(1);
});

test("React: a router's link is given each section's address and state", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=nav-link");
  const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  await expect(links).toHaveText(["notes:", "Work"]);
  const given = await links.evaluateAll((all) => all.map((a) => JSON.parse((a as HTMLElement).dataset.given ?? "{}")));
  expect(given).toEqual([
    { href: "#home", part: "nav-link", current: null, classed: true },
    { href: "#work", part: "nav-link", current: "true", classed: true },
  ]);
});

test("React: an item that acts tells the line's onAction, from a click or the keyboard", async ({ page, browserName }) => {
  await page.goto("http://localhost:4402/?probe=status-line");
  const button = page.getByRole("button", { name: "? to write to me" });
  await button.click();
  await expect(page.locator("[data-heard]")).toHaveText("write");
  // Safari's Tab skips buttons unless its setting says otherwise; focus it straight, then press as a keyboard does.
  await button.focus();
  await page.keyboard.press(browserName === "webkit" ? "Space" : "Enter");
  await expect(page.locator("[data-heard]")).toHaveText("write\nwrite");
});
