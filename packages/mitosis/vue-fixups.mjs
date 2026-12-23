import { inOrder, startsWith, sure } from "./own.mjs";

/**
 * The one step every Vue component goes through after Mitosis. A part keeps what makes it that part, whatever a page's
 * `attributes` say (own.mjs). And what a text field holds is what it starts with: Vue sets
 * a bound `value` again each time anything about the field is drawn, over what a visitor has typed since; as an
 * attribute (and a <textarea>'s own words) it is only where the field begins, as React's defaultValue is.
 */
export function fixVue(code, source = "") {
  const out = inOrder(code, source, 'v-bind="attributes"')
    .replace(/(<textarea\b(?:(?!<\/textarea>)[^])*?)\s+:value="value"((?:(?!<\/textarea>)[^])*?)><\/textarea>/g, "$1$2>{{ value }}</textarea>")
    .replace(/(<input\b[^>]*?\s):value="value"/g, '$1:value.attr="value"');
  sure(out, startsWith(source, "textarea"), />\{\{ value \}\}<\/textarea>/, "a textarea's value");
  sure(out, startsWith(source, "input"), /:value\.attr="value"/, "an input's value");
  return out;
}
