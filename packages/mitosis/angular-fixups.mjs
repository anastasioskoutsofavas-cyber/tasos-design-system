import { ownership, startsWith, sure } from "./own.mjs";

/** What Mitosis writes to put a part's attributes on it, and what takes its place. */
const MITOSIS_SETS = / {4}const target = typeof changes === "undefined" \? value : changes;\n {4}Object\.keys\(target\)\.forEach\(\(key\) => \{[\s\S]*?\n {4}\}\);\n/;
const SETS = `    const given: Record<string, any> = (typeof changes === "undefined" ? value : changes) ?? {};
    const off = (key: string) =>
      given[key] == null || (given[key] === false && !/^(aria-|data-|draggable$|spellcheck$|contenteditable$)/i.test(key));
    const before = this._given.get(el) ?? new Map<string, { was: string | null; set: string }>();
    for (const [key, { was, set }] of before) {
      const name = key.toLowerCase();
      if (key.startsWith("on")) {
        this._listenerFns.get(key)?.();
        this._listenerFns.delete(key);
      } else if (off(key) && el.getAttribute(name) === set) {
        if (was === null) this.renderer.removeAttribute(el, name);
        else this.renderer.setAttribute(el, name, was);
      }
    }
    const own = this._own[el.localName] ?? [];
    const now = new Map<string, { was: string | null; set: string }>();
    for (const key of Object.keys(given)) {
      const name = key.toLowerCase();
      if (/^class(name)?$/.test(name) || off(key) || own.includes(name)) continue;
      const there = el.getAttribute(name);
      const last = before.get(key);
      now.set(key, { was: last && last.set === there ? last.was : there, set: String(given[key]) });
      if (!key.startsWith("on")) this.renderer.setAttribute(el, name, given[key]);
      else if (typeof given[key] === "function")
        this._listenerFns.set(key, this.renderer.listen(el, key.slice(2).toLowerCase(), given[key]));
    }
    this._given.set(el, now);
`;

/** An element that comes later, when a part turns into another one, is given its attributes once it is there. */
const late = (code) =>
  [...code.matchAll(/@ViewChild\("(elRef\d)"\)/g)]
    .map(([, ref]) => `    if (this.${ref} && !this._given.has(this.${ref}.nativeElement)) this.setAttributes(this.${ref}.nativeElement, this.attributes);\n`)
    .join("");

function attributes(code, source) {
  if (!code.includes("setAttributes(el")) return code;
  if (!MITOSIS_SETS.test(code)) throw new Error("Mitosis writes setAttributes another way now: see angular-fixups.mjs");
  return code
    .replace(MITOSIS_SETS, () => SETS)
    .replace("  _listenerFns =", `  _own: Record<string, string[]> = ${JSON.stringify(Object.fromEntries(ownership(source).map(({ tag, own }) => [tag, own])))};\n  _given = new WeakMap<HTMLElement, Map<string, { was: string | null; set: string }>>();\n  _listenerFns =`)
    .replace(/\n {2}ngOnChanges\(/, (next) => `\n  ngAfterViewChecked() {\n${late(code)}  }\n${next}`);
}

/** Puts back what an onUpdate in the source depends on, which Mitosis leaves out of ngOnChanges. */
function guard(code, source) {
  let out = code;
  for (const [, method, on] of source.matchAll(/onUpdate\(\(\) => \{\s*state\.(\w+)\(\);\s*\}, \[(.*?)\]\);/gs)) {
    const names = [...on.matchAll(/props\.(\w+)/g)].map(([, name]) => `changes["${name}"]`);
    const calls = new RegExp(`(ngOnChanges\\([^]*?\\n      )(this\\.${method}\\(\\);)`);
    if (!names.length || !calls.test(out)) throw new Error(`Mitosis writes ngOnChanges another way now: ${method} isn't there`);
    out = out.replace(calls, (_, before, call) => `${before}if (${names.join(" || ")}) ${call}`);
  }
  const updates = source.split("onUpdate(() =>").length - 1;
  if (updates !== out.split(/if \(changes\["[^)]*\) this\.\w+\(\);/).length - 1) throw new Error("an onUpdate here isn't one call with what it depends on");
  return out;
}

/**
 * The one step every Angular component goes through after Mitosis, the same for all of them:
 *
 * - An element the part names itself is found when the part starts, not after its first draw, so its behaviour can be put
 *   on it as it starts.
 * - Attributes are set as the other frameworks set them: one that is false or missing is off, one no longer given is taken
 *   away and the part's own comes back in its place, an element that comes later has them too, a listener is a function or
 *   nothing, and what makes a part that part is its own (own.mjs), as is its class
 *   (`className` adds to it).
 * - Behaviour starts again only when a setting its source names has changed, not whenever any has.
 * - A slot drawn in more than one place (a part that is one element or another) is held in one template and drawn from
 *   it: Angular fills only the last of two <ng-content>.
 * - A <textarea>'s value is set on the field: as an attribute, it does nothing.
 */
export function fixAngular(code, source = "") {
  let out = guard(attributes(code, source), source)
    .replace(/@ViewChild\("((?!elRef\d)\w+)"\)/g, '@ViewChild("$1", { static: true })')
    .replace(/(<textarea\b[^>]*?)\[attr\.value\]="(\w+)"/g, "$1[value]=\"$2 ?? ''\"");
  sure(out, startsWith(source, "textarea"), /<textarea\b[^>]*?\[value\]="/, "a textarea's value");
  sure(out, /\buseRef</.test(source), /\{ static: true \}/, "an element a part names");
  const places = new Map();
  for (const [whole, name = "content"] of out.matchAll(/<ng-content(?:\s+select="\[([\w-]+)\]")?\s*>\s*<\/ng-content\s*>/g)) {
    places.set(name, [...(places.get(name) ?? []), whole]);
  }
  for (const [name, found] of places) {
    if (found.length < 2) continue;
    const id = `${name.replace(/-(\w)/g, (_, c) => c.toUpperCase())}Slot`;
    for (const whole of new Set(found)) out = out.replaceAll(whole, `<ng-container *ngTemplateOutlet="${id}"></ng-container>`);
    const select = name === "content" ? "" : ` select="[${name}]"`;
    out = out.replace(/template:\s*`/, (open) => `${open}<ng-template #${id}><ng-content${select}></ng-content></ng-template>`);
  }
  return out;
}
