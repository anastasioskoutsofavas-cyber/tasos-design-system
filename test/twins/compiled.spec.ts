// The compiled versions draw React's pixels: each case of every compiled part, in Vue, Svelte and Angular, must be byte
// for byte React's screenshot of it, in Chromium and WebKit.
import { expect, test } from "@playwright/test";
import { cases } from "@tasos/cases";
import { compiled } from "@tasos/mitosis/parts";
import { compiledPages, reactPage, shoot } from "./helpers.js";

for (const part of compiled) {
  for (const c of cases[part]) {
    const id = `${part}/${c.name}`;
    test(`compiled ${id}: Vue, Svelte and Angular draw React's pixels`, async ({ page }, info) => {
      const react = await shoot(page, reactPage(id), id, c);
      for (const [framework, url] of compiledPages) {
        const drawn = await shoot(page, url(id), id, c);
        const same = Buffer.compare(react, drawn) === 0;
        if (!same) {
          await info.attach("react.png", { body: react, contentType: "image/png" });
          await info.attach(`${framework}.png`, { body: drawn, contentType: "image/png" });
        }
        expect.soft(same, `${framework} draws ${id} as React does (both attached if not)`).toBe(true);
      }
    });
  }
}
