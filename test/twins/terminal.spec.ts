// A terminal on a page, in both frameworks: asked and answered from the keyboard, read by a screen reader, drawn as
// text, and showing an answer from its first line and the prompt as it is typed in.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { TerminalReply, TerminalStore } from "@tasos/behaviour";
import { astroPage, reactPage } from "./helpers.js";

const pages = [
  ["React", "http://localhost:4402/?probe=terminal"],
  ["Astro", "http://localhost:4403/terminal/"],
] as const;

const field = (page: Page) => page.getByRole("textbox", { name: "Ask a question" });
const log = (page: Page) => page.getByRole("log", { name: "Answers" });
const turns = (page: Page) => page.locator('[data-part="terminal-turn"]');
const suggestion = (page: Page) => page.locator('[data-part="input-box-suggestion"]');
const asked = (page: Page) => page.evaluate(() => document.documentElement.dataset.asked ?? "");
async function ask(page: Page, line: string) {
  await field(page).fill(line);
  await page.keyboard.press("Enter");
}

for (const [framework, url] of pages) {
  test.describe(framework, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      // Its script has it: the field's height is set.
      await expect(field(page)).toHaveAttribute("style", /height/);
    });

    test("a line sent with Enter thinks, then is answered, and the field is empty again", async ({ page }) => {
      await ask(page, "is it?");
      await expect(field(page)).toHaveValue("");
      await expect(field(page)).toBeFocused();
      const status = turns(page).locator('[data-part="status"]');
      await expect(status).toContainText("Reading…");
      await expect(turns(page)).toContainText("You said is it?.");
      await expect(status).toHaveCount(0);
      await expect(turns(page).locator('[data-part="terminal-asked"]')).toHaveText("is it?");
      expect(await asked(page)).toBe("[is it?]");
    });

    test("its star turns while it thinks, and only then", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await ask(page, "slow");
      const star = page.locator('[data-part="status-glyph"]');
      const first = await star.textContent();
      await expect.poll(() => star.textContent()).not.toBe(first);
      await expect(turns(page)).toContainText("Slowly.");
      await expect(star).toHaveCount(0);
    });

    test("Shift+Enter is a new line, and an empty line asks nothing", async ({ page }) => {
      await field(page).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.type("one");
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("two");
      await expect(field(page)).toHaveValue("one\ntwo");
      expect(await asked(page)).toBe("");
    });

    test("the Enter that ends an input method's words sends nothing", async ({ page }) => {
      await field(page).fill("にほん");
      const prevented = await field(page).evaluate((f) =>
        [{ isComposing: true, keyCode: 13 }, { isComposing: false, keyCode: 229 }].map(
          (init) => !f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init })),
        ),
      );
      expect(prevented).toEqual([false, false]);
      await expect(field(page)).toHaveValue("にほん");
      expect(await asked(page)).toBe("");
    });

    test("a key the page's own handler takes is the page's: Enter sends nothing, and ↑ brings nothing back", async ({ page }) => {
      await ask(page, "one");
      await field(page).fill("hold");
      await field(page).evaluate((f: HTMLTextAreaElement) => f.setSelectionRange(0, 0));
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowUp");
      await expect(field(page)).toHaveValue("hold");
      expect(await asked(page)).toBe("[one]");
      await ask(page, "two");
      expect(await asked(page)).toBe("[one][two]");
    });

    test("a second line sent while the first thinks has its own turn and its own answer, in the order asked", async ({ page }) => {
      await ask(page, "slow");
      await ask(page, "quick");
      await expect(turns(page)).toHaveCount(2);
      await expect(turns(page).nth(1)).toContainText("You said quick.");
      await expect(turns(page).nth(0)).toContainText("Reading…");
      await expect(turns(page).nth(0)).toContainText("Slowly.");
    });

    test("what is asked and answered is drawn as text, never as HTML", async ({ page }) => {
      await ask(page, "<i data-bad>me</i>");
      await expect(turns(page).nth(0)).toContainText("You said <i data-bad>me</i>.");
      await ask(page, "html");
      await expect(turns(page).nth(1)).toContainText("<b data-bad>bold</b>");
      await expect(page.locator("[data-bad]")).toHaveCount(0);
    });

    test("a line that only does something draws no turn, and one that fails says so", async ({ page }) => {
      await ask(page, "nothing");
      await expect(turns(page)).toHaveCount(0);
      // The turn is there only while the answer is awaited: the page keeps watch for it, as a look now and then can miss it.
      await page.evaluate(() => {
        const seen = new MutationObserver(() => {
          if (document.querySelector('[data-part="terminal-turn"]')) document.body.dataset.thought = "";
        });
        seen.observe(document.body, { childList: true, subtree: true });
      });
      await ask(page, "later nothing");
      await expect(page.locator("body")).toHaveAttribute("data-thought", "");
      await expect(turns(page)).toHaveCount(0);
      await ask(page, "broken");
      await expect(turns(page)).toContainText("Lost.");
    });

    test("↑ and ↓ bring back what was sent, then what was being typed", async ({ page }) => {
      await ask(page, "one");
      await ask(page, "two");
      await page.keyboard.type("dra");
      // In the middle of a line the arrow is the caret's.
      await page.keyboard.press("ArrowUp");
      await expect(field(page)).toHaveValue("dra");
      await field(page).evaluate((f: HTMLTextAreaElement) => f.setSelectionRange(0, 0));
      for (const value of ["two", "one", "one"]) {
        await page.keyboard.press("ArrowUp");
        await expect(field(page)).toHaveValue(value);
      }
      for (const value of ["two", "dra", "dra"]) {
        await page.keyboard.press("ArrowDown");
        await expect(field(page)).toHaveValue(value);
      }
    });

    test("the suggestions type themselves and rest on the last, and go while the field is in use", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.reload();
      await expect(suggestion(page)).toContainText("when is the shed open?", { timeout: 15_000 });
      await field(page).focus();
      await expect(suggestion(page).filter({ visible: true })).toHaveCount(0);
      await field(page).fill("mine");
      await field(page).blur();
      await expect(suggestion(page).filter({ visible: true })).toHaveCount(0);
      await field(page).fill("");
      await field(page).blur();
      // It rests on what it rested on, without typing it all again.
      await expect(suggestion(page)).toContainText("when is the shed open?", { timeout: 500 });
    });

    test("under reduced motion the first suggestion is there, still", async ({ page }) => {
      await expect(suggestion(page)).toContainText("what grows in the shade?", { timeout: 500 });
    });

    test("the log is a polite one with a name, and the page has no accessibility findings", async ({ page }) => {
      await ask(page, "hello");
      await expect(turns(page)).toContainText("You said hello.");
      await expect(log(page)).toHaveAttribute("aria-live", "polite");
      const { violations } = await new AxeBuilder({ page }).include('[data-part="terminal"]').analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });

    test("the end stays in view as the conversation grows", async ({ page }) => {
      for (let i = 0; i < 12; i++) await ask(page, `line ${i}`);
      await expect(turns(page).last()).toContainText("You said line 11.");
      const left = () =>
        page.locator('[data-part="window-body"]').evaluate((b) => [b.scrollHeight > b.clientHeight, b.scrollHeight - b.clientHeight - b.scrollTop < 2]);
      await expect.poll(left).toEqual([true, true]);
    });

    // From an answer that fits with the prompt under it to one taller than the window, and the lengths between: there
    // the answer fits alone, and its first line went out of view all the same.
    test("an answer shows from its question on, however long it is, and the end is in view where both fit", async ({ page }) => {
      const at: { top: number; left: number }[] = [];
      for (const n of [5, 60, 90, 120, 150, 180, 240, 400]) {
        await ask(page, `${n} words`);
        await expect(turns(page).last()).toContainText(`leaf${n}`);
        await expect(turns(page).last().locator('[data-part="status"]')).toHaveCount(0);
        at.push(
          await page.locator('[data-part="window-body"]').evaluate(async (b) => {
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const pad = parseFloat(getComputedStyle(b).paddingTop);
            const turn = [...b.querySelectorAll('[data-part="terminal-turn"]')].at(-1)!;
            return {
              top: Math.round(turn.getBoundingClientRect().top - b.getBoundingClientRect().top - pad),
              left: Math.round(b.scrollHeight - b.clientHeight - b.scrollTop),
            };
          }),
        );
      }
      // Its first line is never above the view, and it is lower only where the end is in view.
      for (const { top, left } of at) {
        expect(top, JSON.stringify(at)).toBeGreaterThanOrEqual(-1);
        expect(Math.min(top, left), JSON.stringify(at)).toBeLessThanOrEqual(1);
      }
      // Both happened: a short answer with the end in view, a long one from its top.
      expect(at[0].left).toBeLessThanOrEqual(1);
      expect(at.at(-1)!.left).toBeGreaterThan(1);
    });

    // A browser brings only the caret's line into view by itself: the rest of the box, and the status line, stayed below.
    for (const [how, key] of [["a letter typed", "a"], ["a line brought back with ↑", "ArrowUp"]] as const)
      test(`after a long answer the prompt is out of view, and ${how} shows all of it`, async ({ page }) => {
        await ask(page, "400 words");
        await expect(turns(page).last()).toContainText("leaf400");
        const left = () => page.locator('[data-part="window-body"]').evaluate((b) => Math.round(b.scrollHeight - b.clientHeight - b.scrollTop));
        await expect.poll(left).toBeGreaterThan(100);
        await page.keyboard.press(key);
        await expect(field(page)).toHaveValue(key === "a" ? "a" : "400 words");
        await expect.poll(left).toBeLessThanOrEqual(1);
        await expect(field(page)).toBeInViewport({ ratio: 1 });
      });

    test("typing moves nothing while the prompt is in view, and shows no more than the terminal where more is under it", async ({ page }) => {
      const body = page.locator('[data-part="window-body"]');
      const at = () =>
        body.evaluate((b) => {
          const bottom = (el: Element) => Math.round(el.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom);
          return { scrolled: Math.round(b.scrollTop), terminal: bottom(b.querySelector('[data-part="terminal"]')!) };
        });
      // A window just tall enough for the prompt: what is under it is cut off, and stays so.
      await body.evaluate((b) => {
        const form = b.querySelector("form")!.getBoundingClientRect();
        b.style.height = `${form.bottom - b.getBoundingClientRect().top + 4}px`;
        b.append(Object.assign(document.createElement("div"), { style: "height: 3000px" }));
      });
      await field(page).focus();
      await page.keyboard.type("ab");
      await expect(field(page)).toHaveValue("ab");
      expect((await at()).scrolled).toBe(0);
      await ask(page, "400 words");
      await expect(turns(page).last()).toContainText("leaf400");
      await expect.poll(async () => (await at()).terminal).toBeGreaterThan(100);
      await page.keyboard.type("a");
      await expect(field(page)).toBeInViewport({ ratio: 1 });
      // The terminal's end is at the view's, give or take the window's own padding.
      await expect.poll(async () => Math.abs((await at()).terminal)).toBeLessThan(24);
    });
  });
}

test("React: a printed page taller than the view shows from its first line", async ({ page }) => {
  await page.goto(pages[0][1]);
  await ask(page, "print");
  await expect(page.locator('[data-part="printout"]')).toBeVisible();
  await expect
    .poll(() =>
      page.locator('[data-part="window-body"]').evaluate((b) => {
        const pad = parseFloat(getComputedStyle(b).paddingTop);
        return Math.round(b.querySelector('[data-part="terminal-turn"]')!.getBoundingClientRect().top - b.getBoundingClientRect().top - pad);
      }),
    )
    .toBe(0);
});

test("React: Enter sends while React is changing the page, when its own events hear nothing", async ({ page }) => {
  await page.goto(pages[0][1]);
  await expect(field(page)).toHaveAttribute("style", /height/);
  await field(page).fill("one");
  await page.getByRole("button", { name: "Enter as the page changes" }).click();
  await expect(turns(page)).toContainText("You said one.");
  await expect(field(page)).toHaveValue("");
  expect(await asked(page)).toBe("[one]");
});

test("React: something else takes the prompt's place, and what was being typed and sent is there after it", async ({ page }) => {
  await page.goto(pages[0][1]);
  await ask(page, "one");
  await field(page).fill("half a line");
  const swap = page.getByRole("button", { name: "Swap" });
  await swap.click();
  await expect(field(page)).toHaveCount(0);
  await expect(page.getByText("Something else")).toBeVisible();
  await swap.click();
  await expect(field(page)).toHaveValue("half a line");
  await field(page).fill("");
  await page.keyboard.press("ArrowUp");
  await expect(field(page)).toHaveValue("one");
});

test("React: the prompt that comes back takes the focus back, if it was there or in what stood in its place", async ({ page }) => {
  await page.goto(pages[0][1]);
  const done = page.getByRole("button", { name: "Done" });
  // From the field, to nothing, and back.
  await field(page).fill("swap");
  await page.keyboard.press("Enter");
  await expect(done).toBeVisible();
  await done.evaluate((b: HTMLElement) => b.click());
  await expect(field(page)).toBeFocused();
  // From what stood in its place.
  await page.keyboard.press("Enter");
  await done.focus();
  await page.keyboard.press("Enter");
  await expect(field(page)).toBeFocused();
  // Never from elsewhere on the page.
  await page.keyboard.press("Enter");
  await expect(done).toBeVisible();
  const swap = page.getByRole("button", { name: "Swap" });
  await swap.focus();
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("swap");
  await expect(swap).toBeFocused();
});

test("Astro: a conversation put back in another order is drawn in it, and what is where it was isn't touched", async ({ page }) => {
  await page.goto(pages[1][1]);
  await expect(field(page)).toHaveAttribute("style", /height/);
  const put = (...ids: number[]) =>
    page.evaluate((ids) => {
      const { store } = window as unknown as { store: TerminalStore<TerminalReply> };
      const had = new Map(store.get().map((t) => [t.id, t]));
      const log = document.querySelector('[role="log"]')!;
      const seen = new MutationObserver(() => {});
      seen.observe(log, { childList: true });
      store.restore(ids.map((id) => had.get(id) ?? { id, question: `q${id}`, reply: { text: `a${id}` } }));
      return seen.takeRecords().length;
    }, ids);
  const order = () => page.locator('[data-part="terminal-asked"]').allTextContents();
  await put(1, 2, 3);
  expect(await put(3, 1, 4, 2)).toBeGreaterThan(0);
  expect(await order()).toEqual(["q3", "q1", "q4", "q2"]);
  expect(await put(3, 1, 4, 2), "nothing moves when nothing has").toBe(0);
  expect(await put(3, 1, 4, 2, 5), "a turn at the end is only added").toBe(1);
  expect(await order()).toEqual(["q3", "q1", "q4", "q2", "q5"]);
});

test("Astro: a prompt attached twice keeps the first, and sends each line once", async ({ page }) => {
  await page.goto(pages[1][1]);
  await expect(field(page)).toHaveAttribute("style", /height/);
  expect(await page.evaluate(() => (window as unknown as { attachAgain: () => boolean }).attachAgain())).toBe(true);
  await ask(page, "once");
  expect(await asked(page)).toBe("[once]");
  await expect(page.locator("body")).not.toHaveAttribute("data-twice");
});

test("Astro: an answer's links go where they say, and one out says it opens a new tab", async ({ page }) => {
  await page.goto(pages[1][1]);
  await ask(page, "links");
  await expect(page.getByRole("link", { name: "Here", exact: true })).toHaveAttribute("href", "/plans/");
  const out = page.getByRole("link", { name: "Out (opens in a new tab)", exact: true });
  await expect(out).toHaveAttribute("target", "_blank");
  await expect(out).toHaveAttribute("rel", "noopener noreferrer");
});

test("Astro: a terminal its client router brings in answers, once for each line", async ({ page }) => {
  await page.goto("http://localhost:4403/router/one/");
  await page.evaluate(() => (document.querySelector('a[href="/router/two/"]') as HTMLElement).click());
  await expect(page).toHaveURL("http://localhost:4403/router/two/");
  // Swapped in, and its script has it.
  await expect(field(page)).toHaveAttribute("style", /height/);
  await ask(page, "hello");
  await expect(turns(page)).toHaveCount(1);
  await expect(turns(page)).toContainText("Page two heard hello.");
});

for (const [framework, url] of [["React", reactPage], ["Astro", astroPage]] as const) {
  test(`${framework}: what takes the prompt's place and the status line are each on a line of their own`, async ({ page }) => {
    await page.goto(url("terminal/instead"));
    const box = async (text: string) => (await page.getByText(text, { exact: true }).boundingBox())!;
    const [question, status] = [await box("Send this to the gardener? (y/n)"), await box("~/garden")];
    expect(status.y).toBeGreaterThanOrEqual(question.y + question.height);
  });
}
