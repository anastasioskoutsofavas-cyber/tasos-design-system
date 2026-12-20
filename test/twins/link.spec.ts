// A link hands every prop to the component it is given, as a site hands it its router's link (Next's <Link>), and
// keeps its own look on it.
import { expect, test } from "@playwright/test";

test("a link passes its props to the component it is given", async ({ page }) => {
  await page.goto("http://localhost:4402/?probe=link-component");
  const a = page.locator("a[data-fake]");
  await expect(a).toHaveAttribute("href", "/x");
  await expect(a).toHaveAttribute("aria-current", "page");
  await expect(a).toHaveAttribute("data-part", "link");
  await expect(a).toHaveAttribute("data-prefetch", "false");
  await expect(a).toHaveText("Read the notes");
  // The atom's class came with it: under the pointer the link takes the action colour and drops its underline.
  await a.hover();
  await expect(a).toHaveCSS("color", "rgb(29, 115, 116)");
  await expect(a).toHaveCSS("text-decoration-line", "none");
});
