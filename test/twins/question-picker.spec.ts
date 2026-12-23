// The question picker's keys and clicks, in every framework. Each app has a page with two pickers, the second in a
// form, which writes what it hears into [data-heard], a line each: "<picker> change <value>" (the radios' own
// change), "<picker> pick <value>", "first enter", and "second sent" when the second's form is sent.
import { expect, test, type Page } from "@playwright/test";
import { compiledPages, compiledProbe } from "./helpers.js";

const pages = [
  ["React", "http://localhost:4402/?probe=question-picker"],
  ["Astro", "http://localhost:4403/picker/"],
  ...compiledPages.map(([framework]) => [framework, compiledProbe(framework, "question-picker")] as const),
] as const;

const lines = async (page: Page) =>
  ((await page.locator("[data-heard]").textContent()) ?? "").split("\n").filter(Boolean);
/** What the page has heard, once it has heard as many lines as expected and a moment has passed with no more. */
async function heard(page: Page, expected: string[]) {
  await expect.poll(() => lines(page)).toHaveLength(expected.length);
  await page.waitForTimeout(100);
  expect(await lines(page)).toEqual(expected);
}
const first = (page: Page) => page.getByRole("group", { name: "First?" });
const second = (page: Page) => page.getByRole("group", { name: "Second?" });
const own = (page: Page) => first(page).getByRole("textbox", { name: "Something else" });

for (const [framework, url] of pages) {
  test.describe(framework, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      await first(page).waitFor();
    });

    test("a letter picks, and the focus follows", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("b");
      const bread = first(page).getByRole("radio", { name: "Bread" });
      await expect(bread).toBeChecked();
      await expect(bread).toBeFocused();
      await heard(page, ["first change b", "first pick b"]);
    });

    test("a letter held down picks once", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      for (let i = 0; i < 4; i++) await page.keyboard.down("b");
      await page.keyboard.up("b");
      await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
      await heard(page, ["first change b", "first pick b"]);
    });

    test("a number does the same", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("3");
      const cheese = first(page).getByRole("radio", { name: "Cheese" });
      await expect(cheese).toBeChecked();
      await expect(cheese).toBeFocused();
      await heard(page, ["first change c", "first pick c"]);
    });

    test("the last option's letter goes into the own words", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("d");
      await expect(first(page).getByRole("radio", { name: "Something else" })).toBeChecked();
      await expect(own(page)).toBeFocused();
      await heard(page, ["first change other", "first pick other"]);
    });

    test("a letter typed in the own words is a letter", async ({ page }) => {
      await own(page).focus();
      await page.keyboard.type("ab");
      await expect(own(page)).toHaveValue("ab");
      await expect(first(page).getByRole("radio", { name: "Apples" })).not.toBeChecked();
      await heard(page, ["first change other"]);
    });

    test("a modifier leaves the key to the browser", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("Control+b");
      await expect(first(page).getByRole("radio", { name: "Bread" })).not.toBeChecked();
      await heard(page, []);
    });

    test("a click picks once the click is done", async ({ page }) => {
      await first(page).locator("[data-part='question-picker-option']").nth(1).click();
      await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
      await heard(page, ["first change b", "first pick b"]);
    });

    test("an option takes a click anywhere in it, to its corners, once", async ({ page }) => {
      const option = first(page).locator("[data-part='question-picker-option']").nth(1);
      const box = (await option.boundingBox())!;
      const places = [[2, 2], [box.width - 2, 2], [2, box.height - 2], [box.width - 2, box.height - 2], [box.width / 2, box.height / 2]];
      const told: string[] = [];
      for (const [x, y] of places) {
        // Another answer first, so each click has to choose for itself.
        await first(page).getByRole("radio", { name: "Bread" }).focus();
        await page.keyboard.press("ArrowUp");
        await expect(first(page).getByRole("radio", { name: "Apples" })).toBeChecked();
        await option.click({ position: { x: x!, y: y! } });
        await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
        told.push("first change a", "first change b", "first pick b");
        await heard(page, told);
      }
    });

    test("arrows choose without picking", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
      await heard(page, ["first change b"]);
    });

    test("Enter is heard", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("Enter");
      await heard(page, ["first enter"]);
    });

    test("Enter while composing is not heard", async ({ page }) => {
      await first(page)
        .getByRole("radio", { name: "Apples" })
        .evaluate((e) => {
          const composing = { key: "Enter", isComposing: true, bubbles: true, cancelable: true };
          e.dispatchEvent(new KeyboardEvent("keydown", composing));
        });
      await heard(page, []);
    });

    test("Enter that ends a composition is not heard", async ({ page }) => {
      // WebKit sends the Enter that commits an input method's words after the composition ends: not composing any
      // more, but with the key code 229 of a key the input method took.
      await first(page)
        .getByRole("radio", { name: "Apples" })
        .evaluate((e) => {
          const ending = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
          Object.defineProperty(ending, "keyCode", { get: () => 229 });
          e.dispatchEvent(ending);
        });
      await heard(page, []);
    });

    test("Enter on a link in the hint is the link's", async ({ page }) => {
      await first(page)
        .locator("[data-part='question-picker-hint']")
        .evaluate((hint) => {
          const link = document.createElement("a");
          link.href = "#followed";
          link.textContent = "the notes";
          hint.append(" ", link);
        });
      await first(page).getByRole("link", { name: "the notes" }).focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#followed$/);
      await heard(page, []);
    });

    test("clicking into the own words checks its option", async ({ page }) => {
      await own(page).click();
      await expect(first(page).getByRole("radio", { name: "Something else" })).toBeChecked();
      await heard(page, ["first change other"]);
    });

    test("tabbing through the own words keeps the answer", async ({ page }) => {
      await first(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("ArrowDown");
      await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
      await page.keyboard.press("Tab");
      await expect(own(page)).toBeFocused();
      await expect(first(page).getByRole("radio", { name: "Bread" })).toBeChecked();
    });

    test("two pickers keep to themselves", async ({ page }) => {
      await second(page).getByRole("radio", { name: "Apples" }).focus();
      await page.keyboard.press("b");
      await expect(second(page).getByRole("radio", { name: "Bread" })).toBeChecked();
      await expect(first(page).getByRole("radio", { name: "Bread" })).not.toBeChecked();
      await heard(page, ["second change b", "second pick b"]);
      const ids = await page.locator("[data-part='question-picker-hint']").evaluateAll((ps) => ps.map((p) => p.id));
      expect(ids).toHaveLength(2);
      expect(ids.every(Boolean) && ids[0] !== ids[1]).toBe(true);
    });
  });
}

test("Astro: a picker swapped in by the router picks", async ({ page }) => {
  await page.goto("http://localhost:4403/router/one/");
  // The first page has a picker too, so the picker's script has run already: only the router's page-load event can
  // attach the one the second page brings.
  await page.getByRole("group", { name: "Page one?" }).waitFor();
  const landed = page.evaluate(
    () => new Promise((done) => document.addEventListener("astro:page-load", done, { once: true })),
  );
  await page.getByRole("link", { name: "The second page" }).click();
  await landed;
  await expect(page).toHaveTitle(/Page two/);
  const picker = page.getByRole("group", { name: "Page two?" });
  await picker.getByRole("radio", { name: "Apples" }).focus();
  await page.keyboard.press("b");
  await expect(picker.getByRole("radio", { name: "Bread" })).toBeChecked();
});

test("Astro: attaching twice keeps one", async ({ page }) => {
  await page.goto("http://localhost:4403/picker/");
  await page.evaluate(() => (window as unknown as { attachAgain: () => void }).attachAgain());
  await first(page).getByRole("radio", { name: "Apples" }).focus();
  await page.keyboard.press("b");
  await heard(page, ["first change b", "first pick b"]);
});

test("Astro: a picker the Astro script didn't draw is left alone", async ({ page }) => {
  // A React picker on an Astro page carries the same data-part: only Astro's own markup is the Astro script's.
  await page.goto("http://localhost:4403/picker/");
  await first(page).waitFor();
  await page.evaluate(() => {
    const other = document.createElement("fieldset");
    other.dataset.part = "question-picker";
    other.innerHTML = ["Apples", "Bread"]
      .map((label, i) => `<label data-part="question-picker-option"><input type="radio" name="elsewhere" value="${i}"> ${label}</label>`)
      .join("");
    other.insertAdjacentHTML("afterbegin", "<legend>Elsewhere?</legend>");
    document.body.append(other);
    document.dispatchEvent(new Event("astro:page-load"));
  });
  const elsewhere = page.getByRole("group", { name: "Elsewhere?" });
  await elsewhere.getByRole("radio", { name: "Apples" }).focus();
  await page.keyboard.press("b");
  await expect(elsewhere.getByRole("radio", { name: "Bread" })).not.toBeChecked();
});

test("Astro: Enter that no listener answers sends the picker's form", async ({ page }) => {
  await page.goto("http://localhost:4403/picker/");
  await second(page).getByRole("radio", { name: "Apples" }).focus();
  await page.keyboard.press("Enter");
  await heard(page, ["second sent"]);
});
