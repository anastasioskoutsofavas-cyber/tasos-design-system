/**
 * Whose word is last on a part's outer element: the page's `attributes`, or the part's. A source says so by its order, as
 * JSX does: what it sets before `{...props.attributes}` a page may replace, and what it sets after is the part's own.
 * A setting it only hands on (`href={props.href}`) is the page's either way.
 * Mitosis loses that order (it writes the plain attributes first), so the fix-up steps put it back from here.
 */
const SPREAD = "{...props.attributes}";

/**
 * A fix-up step is written for what Mitosis writes today: where the source has the thing it fixes, its result is looked
 * for, so a Mitosis that writes it another way stops the build instead of leaving it unfixed.
 */
export function sure(code, needed, written, what) {
  if (needed && !written.test(code)) throw new Error(`Mitosis writes ${what} another way now, so it wasn't fixed`);
}
/** Whether a source's `tag` starts with the value its page gives it. */
export const startsWith = (source, tag) => new RegExp(`<${tag}\\b[^>]*\\svalue=\\{props\\.value\\}`).test(source);

/** Where an opening tag that starts at `from` ends: past its ">", which quotes and braces may hold others of. */
function tagEnd(code, from) {
  let quote = "";
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i];
    if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return i + 1;
  }
  throw new Error("an opening tag here never ends");
}

/** An opening tag's attributes, as written, each with its plain name: ":title", "[attr.title]", "{title}" and "title" are one. */
function attributesOf(tag) {
  const inside = tag.replace(/^<[\w.-]+/, "").replace(/\/?>$/, "");
  const found = [];
  let start = -1;
  let quote = "";
  let depth = 0;
  for (let i = 0; i <= inside.length; i++) {
    const c = inside[i] ?? " ";
    if (start >= 0 && !quote && depth === 0 && /\s/.test(c)) {
      const text = inside.slice(start, i);
      const name = text.startsWith("{...") ? text : text.split("=")[0].replace(/^(v-bind:|:|\[attr\.|\[)/, "").replace(/\]$/, "").replace(/\.attr$/, "").replace(/^\{(\w+)\}$/, "$1");
      found.push({ name, text });
      start = -1;
    } else if (start < 0 && !/\s/.test(c)) start = i;
    if (start < 0) continue;
    if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
  }
  return found;
}

/** For each element of a source that takes the page's attributes: its tag, what a page may replace, and what it can't. */
export function ownership(source) {
  const found = [...source.matchAll(/\{\.\.\.props\.attributes\}/g)].map(({ index }) => {
    const from = source.lastIndexOf("<", index);
    const tag = source.slice(from, tagEnd(source, from));
    const all = attributesOf(tag);
    const names = all.map((a) => a.name);
    const at = names.indexOf(SPREAD);
    if (at < 0) throw new Error(`can't read this tag's attributes: ${tag}`);
    const handed = all.filter(({ name, text }) => !name.startsWith("data-") && /^[\w-]+=\{props\.\w+\}$/.test(text)).map((a) => a.name);
    return {
      tag: /^<([\w-]+)/.exec(tag)[1],
      replaceable: [...new Set([...names.slice(0, at), ...handed])],
      own: names.slice(at + 1).filter((n) => !handed.includes(n) && !/^(class|style|ref|key|on[A-Z]\w*)$/.test(n)),
    };
  });
  // Read any other way, a part would go out unguarded and say nothing.
  if (source.split("props.attributes").length - 1 !== found.length) throw new Error(`take the page's attributes as ${SPREAD}, and nowhere else`);
  if (new Set(found.map((f) => f.tag)).size !== found.length) throw new Error("two elements of one tag here take the page's attributes: they can't be told apart");
  return found;
}

/** Puts the page's attributes (`spread`, as the framework writes them) back in their place in each such element. */
export function inOrder(code, source, spread) {
  let out = code;
  for (const { tag, replaceable } of ownership(source)) {
    const starts = [...out.matchAll(new RegExp(`<${tag}(?=[\\s>])`, "g"))].map((m) => m.index);
    const from = starts.find((at) => out.slice(at, tagEnd(out, at)).includes(spread));
    if (from === undefined) throw new Error(`no <${tag}> here takes the page's attributes`);
    const whole = out.slice(from, tagEnd(out, from));
    const all = attributesOf(whole).filter((a) => a.text !== spread);
    const first = all.filter((a) => replaceable.includes(a.name));
    const rest = all.filter((a) => !replaceable.includes(a.name));
    const written = [...first, { text: spread }, ...rest].map((a) => `\n    ${a.text}`).join("");
    out = out.slice(0, from) + `<${tag}${written}\n  ${whole.endsWith("/>") ? "/>" : ">"}` + out.slice(from + whole.length);
  }
  return out;
}
