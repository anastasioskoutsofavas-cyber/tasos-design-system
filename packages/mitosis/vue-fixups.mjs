/**
 * The one step every Vue component goes through after Mitosis: what a text field holds is what it starts with. Vue sets
 * a bound `value` again each time anything about the field is drawn, over what a visitor has typed since; as an
 * attribute (and a <textarea>'s own words) it is only where the field begins, as React's defaultValue is.
 */
export function fixVue(code) {
  return code
    .replace(/(<textarea\b(?:(?!<\/textarea>)[^])*?)\s+:value="value"((?:(?!<\/textarea>)[^])*?)><\/textarea>/g, "$1$2>{{ value }}</textarea>")
    .replace(/(<input\b[^>]*?\s):value="value"/g, '$1:value.attr="value"');
}
