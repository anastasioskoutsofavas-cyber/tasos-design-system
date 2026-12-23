import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { redirects } from "./redirects-lib.mjs";

const HOME = "https://example.com/system/";
const files = redirects(["index.html", "flow/vue/index.html", "storybook/react/iframe.html"], HOME, "/old/");
/** Where a page's script sends someone at this address. */
const sent = (html, pathname, search = "", hash = "") => {
  let to;
  runInNewContext(/<script>(.*)<\/script>/.exec(html)[1], { location: { pathname, search, hash, replace: (x) => (to = x) } });
  return to;
};

test("each page sends on to the same page, with a story or a place on the page kept", () => {
  assert.equal(sent(files["index.html"], "/old/"), HOME);
  assert.equal(sent(files["flow/vue/index.html"], "/old/flow/vue/", "", "#made-of"), `${HOME}flow/vue/#made-of`);
  assert.equal(sent(files["storybook/react/iframe.html"], "/old/storybook/react/iframe.html", "?id=glyph"), `${HOME}storybook/react/iframe.html?id=glyph`);
});

test("without scripts each page still sends on, and names its new address for search engines", () => {
  assert.match(files["flow/vue/index.html"], /<meta http-equiv="refresh" content="0; url=https:\/\/example\.com\/system\/flow\/vue\/">/);
  assert.match(files["flow/vue/index.html"], /<link rel="canonical" href="https:\/\/example\.com\/system\/flow\/vue\/">/);
});

test("any other address is sent to the same path, and never off the new site", () => {
  assert.equal(sent(files["404.html"], "/old/flow", "?a=1"), `${HOME}flow?a=1`);
  assert.equal(sent(files["404.html"], "//evil.example/"), HOME);
});
