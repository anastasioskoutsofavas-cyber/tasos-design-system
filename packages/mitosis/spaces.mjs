/**
 * Leaves in a template only the spaces its source writes out ({" " + ""}), as JSX does. Mitosis's formatting puts line
 * breaks between elements, which Svelte and Angular would draw as spaces. Our sources write no words outside an
 * expression, so whatever is loose between tags and expressions is formatting.
 */
export function jsxSpaces(template) {
  let out = "";
  let i = 0;
  const copy = (to) => {
    out += template.slice(i, to);
    i = to;
  };
  /** The place after the string that starts at `from`. */
  const string = (from) => {
    let to = from + 1;
    while (to < template.length && template[to] !== template[from]) to += template[to] === "\\" ? 2 : 1;
    return to + 1;
  };
  /** The place after the braces that open at `from`. */
  const braces = (from) => {
    let depth = 0;
    for (let at = from; at < template.length; at++) {
      if (`"'\``.includes(template[at])) at = string(at) - 1;
      else if (template[at] === "{") depth++;
      else if (template[at] === "}" && --depth === 0) return at + 1;
    }
    throw new Error("a brace isn't closed");
  };
  /** The place after the tag that opens at `from`. */
  const tag = (from) => {
    for (let at = from; at < template.length; at++) {
      if (template[at] === '"' || template[at] === "'") at = template.indexOf(template[at], at + 1);
      else if (template[at] === "{") at = braces(at) - 1;
      else if (template[at] === ">") return at + 1;
    }
    throw new Error("a tag isn't closed");
  };
  while (i < template.length) {
    if (template.startsWith("<!--", i)) copy(template.indexOf("-->", i) + 3);
    else if (template[i] === "<") copy(tag(i));
    else if (template[i] === "{") copy(braces(i));
    else if (/\s/.test(template[i])) i++;
    else throw new Error(`words outside an expression: ${template.slice(i, i + 40)}`);
  }
  return out;
}
