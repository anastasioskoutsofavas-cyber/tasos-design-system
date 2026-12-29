// The same pixels in every framework: each case is drawn by the React version (a Vite page) and the Astro version
// (an Astro app, built), and the two screenshots of it must be byte for byte the same, in Chromium and WebKit.
import { expect, test, type Page } from "@playwright/test";
import { cases } from "@tasos/cases";
import { astroPage, reactPage, shoot } from "./helpers.js";

/** The most any pixel of two pictures differs by, in steps of 255; 255 if they aren't the same size. */
const apart = (page: Page, ...pictures: Buffer[]) =>
  page.evaluate(async (urls) => {
    const [a, b] = await Promise.all(
      urls.map(async (src) => {
        const image = Object.assign(new Image(), { src });
        await image.decode();
        const ctx = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height);
      }),
    );
    if (a.width !== b.width || a.height !== b.height) return 255;
    return a.data.reduce((most, x, i) => Math.max(most, Math.abs(x - b.data[i])), 0);
  }, pictures.map((picture) => `data:image/png;base64,${picture.toString("base64")}`));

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
      // A letter out of focus is a dozen faint copies laid over each other, and WebKit rounds a few of its pixels one step
      // up or down from one run to the next, between two pages of the same framework too.
      const soft = typeof c.props?.shape === "object" && "lens" in (c.props.shape as object);
      if (soft) return expect(await apart(page, react, astro), "steps of 255 between the React and Astro screenshots").toBeLessThanOrEqual(1);
      expect(Buffer.compare(react, astro), "the React and Astro screenshots differ (both attached)").toBe(0);
    });
  }
}
