import { inOrder, sure } from "./own.mjs";

const RUNES_OFF = "<svelte:options runes={false} />\n";

/**
 * The one step every Svelte component goes through after Mitosis, the same for all of them:
 *
 * - A prop its type calls optional is given `undefined` to start with: without it, Svelte's types ask an app for it.
 * - The module script is written as Svelte 5 writes it, and Mitosis's own style helper says what it takes.
 * - It says it is written without runes, so an app that asks for them in every file can still use it.
 * - A slot that also takes words (`did`) draws the slot when it is filled: Svelte 5 hands a slot's content over under the
 *   same name, as a function, which would be printed.
 * - A part keeps what makes it that part, whatever a page's `attributes` say (own.mjs), and a style of the page's is added to the
 *   part's, not lost to it.
 */
export function fixSvelte(written, source = "") {
  // In Svelte the last `style` wins whole: the page's own follows the part's in one.
  const code = inOrder(written, source, "{...attributes}").replace(
    /(\{\.\.\.attributes\}\s+style=\{stringifyStyles\(\{[^]*?\}\))\}/g,
    '$1 + String(attributes?.style ?? "")}',
  );
  const slots = [...code.matchAll(/<slot name="(\w+)"/g)].map(([, name]) => name);
  const out = RUNES_OFF + slots
    .reduce((out, name) => out.replaceAll(`{${name}}`, `{$$$$slots.${name} ? "" : ${name}}`), code)
    .replace(/^(\s*export let (\w+): \w+\["\2"\]);$/gm, (line, declared, name) =>
      new RegExp(`\\b${name}\\?:`).test(code) ? `${declared} = undefined;` : line,
    )
    .replaceAll('<script context="module"', "<script module")
    .replaceAll("stringifyStyles(stylesObj)", "stringifyStyles(stylesObj: Record<string, unknown>)");
  sure(out, /\bfunction stringifyStyles\(/.test(code), /function stringifyStyles\(stylesObj: /, "its style helper");
  sure(out, source.includes("export type"), /<script module\b/, "the module script");
  const styled = /\{\.\.\.props\.attributes\}[^>]*\sstyle=/.test(source);
  sure(out, styled, /attributes\?\.style/, "a style beside the page's attributes");
  return out;
}
