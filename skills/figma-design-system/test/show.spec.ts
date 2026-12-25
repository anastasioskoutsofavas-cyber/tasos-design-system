// An example that shows nothing says why, by its address, and isn't waited for twice.
import { expect, test } from "@playwright/test";
import { openBrowser } from "../scripts/browser.mjs";

const page = (html: string) => `data:text/html,${encodeURIComponent(`<!doctype html><title>story</title>${html}`)}`;
const how = { root: ".chip", dark: "computer" } as const;

test("a story that fails is told in the words Storybook shows in its place, at once", async () => {
  const browser = await openBrowser();
  const from = Date.now();
  const failed = page('<body class="sb-show-errordisplay"><div class="chip"></div><h1 id="error-message">Cannot read properties of undefined</h1>');
  await expect(browser.show(failed, how)).rejects.toThrow(/^data:.* shows an error: Cannot read properties of undefined$/);
  expect(Date.now() - from).toBeLessThan(8000);
  await browser.close();
});

test("a story without the part's element says which, and where that is written; the second time without a wait", async () => {
  const browser = await openBrowser();
  const empty = page('<div class="chips"></div>');
  await expect(browser.show(empty, how)).rejects.toThrow(/ shows no \.chip\. Check "root" in its map\.$/);
  const from = Date.now();
  await expect(browser.sized(empty, how)).rejects.toThrow(/ shows no \.chip\./);
  await expect(browser.show(empty, how)).rejects.toThrow(/ shows no \.chip\./);
  expect(Date.now() - from).toBeLessThan(8000);
  // Another part's element in the same story is still looked for.
  await (await browser.show(empty, { ...how, root: ".chips" })).close();
  await browser.close();
});

/** A page as Storybook leaves it at first: the story is there, and only when its `play` is over does the channel say so. */
const story = (html: string, then = "", ms = 300) => page(`${html}<script>
  const said = {};
  window.__STORYBOOK_ADDONS_CHANNEL__ = { last: (name) => said[name] };
  ${ms ? `setTimeout(() => { ${then}; said.storyRendered = ["chip"]; }, ${ms})` : ""}
</script>`);

test("the dark theme is turned on once a story is rendered: a decorator's effect, which may set the light one, runs only then", async () => {
  const browser = await openBrowser();
  const light = 'document.documentElement.setAttribute("data-mode", "day")';
  const shown = await browser.show(story('<div class="chip"></div>', light), { root: ".chip", dark: { attribute: "data-mode", on: "night", off: "day" }, theme: "Dark" });
  await shown.waitForFunction(() => (globalThis as { __STORYBOOK_ADDONS_CHANNEL__?: { last(name: string): unknown } }).__STORYBOOK_ADDONS_CHANNEL__?.last("storyRendered"));
  expect(await shown.locator("html").getAttribute("data-mode")).toBe("night");
  await browser.close();
});

test("a look its story makes with a play function is shown as it is when that has ended; one that fails or doesn't end is told", async () => {
  const browser = await openBrowser();
  const sent = 'document.querySelector(".chip").textContent = "Sent"';
  const shown = await browser.show(story('<p class="chip">Fill it in</p>', sent), how);
  expect(await shown.locator(".chip").textContent()).toBe("Sent");
  // As the testing library writes it: in colours for a terminal, with the whole page after it.
  const fails = String.raw`said.playFunctionThrewException = [{ message: "\u001b[31mUnable to find a label with the text of: Email\u001b[39m\n\n<body>" }]`;
  await expect(browser.show(story('<p class="chip">Fill it in</p>', fails), how)).rejects.toThrow(/play function would have it: Unable to find a label with the text of: Email$/);
  await expect(browser.show(story('<p class="chip">Fill it in</p>', "", 0), how)).rejects.toThrow(/hasn't finished/);
  await browser.close();
});

test("a root that is a plain tag is looked for in the story, not in what Storybook keeps in each page for itself", async () => {
  const browser = await openBrowser();
  const own = '<div class="sb-preparing-docs sb-wrapper"><button>Set string</button></div><div class="sb-nopreview sb-wrapper"><h1>No Preview</h1></div><div class="sb-errordisplay sb-wrapper"><h1 id="error-message"></h1></div>';
  for (const [root, html] of [["button", "<button>Save</button>"], ["h1", "<h1>Welcome</h1>"]]) {
    const shown = await browser.show(page(`${own}<div id="storybook-root">${html}</div>`), { ...how, root });
    expect(await shown.locator(root).first().textContent()).toBe(html.replace(/<.*?>/g, ""));
  }
  await browser.close();
});
