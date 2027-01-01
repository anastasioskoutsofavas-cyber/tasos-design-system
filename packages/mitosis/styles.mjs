import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The parts' stylesheet, for the frameworks they are compiled to: every Astro part's own global styles, in the parts'
 * name order. The looks are written once for React and once for Astro, and never a third time.
 */
export function styles(astroDir) {
  return readdirSync(astroDir)
    .filter((f) => f.endsWith(".astro"))
    .sort()
    .map((f) => {
      const blocks = [...readFileSync(join(astroDir, f), "utf8").matchAll(/<style is:global>\n?([\s\S]*?)<\/style>/g)];
      if (blocks.length !== 1) throw new Error(`${f} has ${blocks.length} global style blocks, not one`);
      return `/* ${f.replace(".astro", "")} */\n${blocks[0][1].replace(/^ {2}/gm, "").trimEnd()}\n`;
    })
    .join("\n");
}

/** The rules that go by what is next to or inside what, and how they read where Angular's own elements stand between. */
const throughHosts = [
  [".tds-work-item:not([hidden]) ~ .tds-work-item", ".tds-work-item:not([hidden]) ~ .tds-work-item, tds-work-item + tds-work-item > .tds-work-item"],
  [".tds-input-box-place:has(> input)", ".tds-input-box-place:has(> input, > tds-text-field > input)"],
];

/** The stylesheet for Angular, which keeps an element of its own (<tds-work-item>) round every part. */
export function angularStyles(css) {
  return throughHosts.reduce((out, [rule, through]) => {
    if (!out.includes(rule)) throw new Error(`the stylesheet has no rule for ${rule}`);
    return out.replaceAll(rule, through);
  }, css);
}
