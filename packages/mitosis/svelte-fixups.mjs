/**
 * The one step every Svelte component goes through after Mitosis, the same for all of them:
 *
 * - A prop its type calls optional is given `undefined` to start with: without it, Svelte's types ask an app for it.
 * - The module script is written as Svelte 5 writes it, and Mitosis's own style helper says what it takes.
 */
export function fixSvelte(code) {
  return code
    .replace(/^(\s*export let (\w+): \w+\["\2"\]);$/gm, (line, declared, name) =>
      new RegExp(`\\b${name}\\?:`).test(code) ? `${declared} = undefined;` : line,
    )
    .replaceAll('<script context="module"', "<script module")
    .replaceAll("stringifyStyles(stylesObj)", "stringifyStyles(stylesObj: Record<string, unknown>)");
}
