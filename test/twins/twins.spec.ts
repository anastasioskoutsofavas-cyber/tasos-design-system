// The same pixels in every framework: each case is drawn by the React version (a Vite page) and the Astro version
// (an Astro app, built), and the two screenshots of it must be byte for byte the same, in Chromium and WebKit.
import { expect, test } from "@playwright/test";
import { cases } from "@tasos/cases";
import { astroPage, reactPage, shoot } from "./helpers.js";

for (const [atom, list] of Object.entries(cases)) {
  for (const c of list) {
    const id = `${atom}/${c.name}`;
    test(`${id}: React and Astro draw the same pixels`, async ({ page }, info) => {
      const react = await shoot(page, reactPage(id), id, c);
      const astro = await shoot(page, astroPage(id), id, c);
      if (Buffer.compare(react, astro) !== 0) {
        await info.attach("react.png", { body: react, contentType: "image/png" });
        await info.attach("astro.png", { body: astro, contentType: "image/png" });
      }
      expect(Buffer.compare(react, astro), "the React and Astro screenshots differ (both attached)").toBe(0);
    });
  }
}
