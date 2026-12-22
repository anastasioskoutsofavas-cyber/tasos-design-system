// The diagram's markup and the way it takes its room, the same in every framework: what screen readers hear of it, a
// board where there is room for one, and a column of steps where there isn't.
import { expect, test } from "@playwright/test";
import { astroPage, compiledPages, reactPage } from "./helpers.js";

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage], ...compiledPages] as const) {
  test(`${framework}: the diagram is a figure headed by its title, its steps an ordered list, its wires and lane names hidden`, async ({ page }) => {
    await page.goto(url("diagram/lanes"));
    const figure = page.locator("figure[data-part='diagram'][data-drawing='lanes']");
    await expect(figure.getByRole("heading", { level: 3 })).toHaveText("From a note to a page");
    await expect(figure.locator("ol[data-part='diagram-steps'] > li[data-part='diagram-step']")).toHaveCount(6);
    await expect(figure.getByRole("list").first().getByRole("listitem").first()).toBeVisible();
    await expect(figure.locator("svg[data-part='diagram-wires'][aria-hidden='true']")).toHaveCount(1);
    await expect(figure.locator("svg[data-part='diagram-wires'] > g")).toHaveCount(7);
    await expect(figure.locator("svg[data-part='diagram-wires'] > g[data-join='logged']")).toHaveCount(1);
    await expect(figure.locator("[data-part='diagram-lane']")).toHaveCount(3);
    await expect(figure.locator("[data-part='diagram-lane'][aria-hidden='true']")).toHaveCount(3);
  });

  test(`${framework}: a box reads its kind, tools, name and detail, and hides its sub lines when it has a detail`, async ({ page }) => {
    await page.goto(url("diagram/detail"));
    const box = page.locator("[data-part='diagram-box']");
    await expect(box).toMatchAriaSnapshot(`
      - text: Check
      - list:
        - listitem: Editor
        - listitem: Queue
      - strong: Check
      - text: "Reads the page again: every fact and every link"
    `);
    await expect(box.locator("[data-part='diagram-sub'][aria-hidden='true']")).toHaveText(["every fact", "and every link"]);
    // Drawn for the eye all the same.
    await expect(box.locator("[data-part='diagram-sub']").first()).toBeVisible();
    // A step with no detail says its sub line.
    await page.goto(url("diagram/lanes"));
    const reader = page.locator("[data-part='diagram-step']", { hasText: "writes back" });
    await expect(reader.locator("[data-part='diagram-sub']")).not.toHaveAttribute("aria-hidden");
  });

  test(`${framework}: stacked, a step's detail stands for its sub lines, and a step with none keeps them`, async ({ page }) => {
    await page.goto(url("diagram/stacked"));
    await expect(page.getByText("what was changed")).toBeVisible();
    await expect(page.getByText("writes back")).toBeVisible();
    await expect(page.getByText("in plain words", { exact: true })).toBeHidden();
  });

  test(`${framework}: a box's tools are read once: as tags while the steps stack, as the bar's list on a wide board`, async ({ page }) => {
    const tags = page.locator("[data-part='diagram-box'] > div > div [data-part='tags']").first();
    const tools = page.locator("[data-part='diagram-box'] [data-part='diagram-tools']").first();
    await page.goto(url("diagram/lanes"));
    await expect(tools).toBeVisible();
    await expect(tools).toHaveRole("list");
    await expect(tags).toBeHidden();
    await page.goto(url("diagram/stacked"));
    await expect(tags).toBeVisible();
    await expect(tools).toBeHidden();
  });

  test(`${framework}: a plain board draws no lanes, frame or caption`, async ({ page }) => {
    await page.goto(url("diagram/plain"));
    await expect(page.locator("[data-part='diagram-box']")).toHaveCount(3);
    for (const part of ["diagram-lane", "diagram-frame", "diagram-caption"]) {
      await expect(page.locator(`[data-part='${part}']`)).toHaveCount(0);
    }
    await page.goto(url("diagram/framed"));
    await expect(page.locator("p[data-part='diagram-frame']")).toHaveText("One desk");
    await expect(page.locator("p[data-part='diagram-caption']")).toHaveText("Every page starts as a line, and every change is kept.");
  });

  test(`${framework}: a frame's label sits on the frame's own dashed line`, async ({ page }) => {
    await page.goto(url("diagram/framed"));
    const label = (await page.locator("[data-part='diagram-frame']").boundingBox())!;
    const board = (await page.locator("[data-part='diagram-board']").boundingBox())!;
    expect(Math.abs(label.y + label.height / 2 - board.y)).toBeLessThanOrEqual(1);
    expect(label.x).toBeCloseTo(board.x + 16, 0);
  });

  test(`${framework}: the key goes with the board, and names a line both ways once`, async ({ page }) => {
    await page.goto(url("diagram/lanes"));
    const key = page.locator("[data-part='diagram-key']");
    await expect(key).toBeVisible();
    await expect(key.getByText("Both ways")).toHaveCount(1);
    await page.goto(url("diagram/stacked"));
    await expect(key).toBeHidden();
  });

  test(`${framework}: the board's boxes sit where the engine puts them, over lines that are drawn`, async ({ page }) => {
    await page.goto(url("diagram/lanes"));
    const at = await page.locator("[data-part='diagram-board']").evaluate((board) => {
      const o = board.getBoundingClientRect();
      return [...board.querySelectorAll("[data-part='diagram-box']")].map((b) => {
        const r = b.getBoundingClientRect();
        return [Math.round(r.x - o.x), Math.round(r.width), Math.round(r.height)];
      });
    });
    expect(at).toEqual([[108, 148, 80], [108, 148, 80], [340, 180, 100], [340, 180, 80], [700, 160, 80], [700, 160, 80]]);
    await expect(page.locator("[data-part='diagram-wires']")).toBeVisible();
  });

  test.describe(`${framework}, on a phone`, () => {
    test.use({ viewport: { width: 375, height: 800 } });

    test(`${framework}: with less room than the board, the steps stack`, async ({ page }) => {
      await page.goto(url("diagram/stacked"));
      await expect(page.locator("[data-part='diagram-wires']")).toBeHidden();
      const boxes = await page.locator("[data-part='diagram-box']").evaluateAll((all) =>
        all.map((b) => b.getBoundingClientRect()).map((r) => ({ left: r.left, top: r.top, bottom: r.bottom })),
      );
      expect(new Set(boxes.map((b) => b.left)).size).toBe(1);
      for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThan(boxes[i - 1].bottom);
      const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(scroll).toBe(client);
      // The line between two steps is painted over the window's ground: its spot looks unlike the ground beside it.
      const draft = (await page.locator("[data-part='diagram-box']").nth(1).boundingBox())!;
      const spot = (x: number) => page.screenshot({ clip: { x: draft.x + x, y: draft.y - 50, width: 8, height: 8 } });
      expect(Buffer.compare(await spot(21), await spot(200)), "no line is painted between two steps").not.toBe(0);
      expect(Buffer.compare(await spot(180), await spot(200)), "the ground beside it is plain").toBe(0);
      // A line both ways also points back up.
      const back = page.locator("[data-part='diagram-step'][data-both] > [data-part='diagram-back']");
      await expect(back).toHaveCount(1);
      await expect(back).toBeVisible();
    });
  });
}

test("the Astro diagram ships no script", async ({ request }) => {
  const [diagram, tags] = await Promise.all(["diagram/lanes", "tags/plain"].map(async (id) => (await request.get(astroPage(id))).text()));
  const scripts = (html: string) => html.match(/<script/g)?.length ?? 0;
  expect(scripts(diagram)).toBe(scripts(tags));
});
