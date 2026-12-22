/**
 * The one step every Angular component goes through after Mitosis, the same for all of them:
 *
 * - An element the part names itself is found when the part starts, not after its first draw, so its behaviour can be put
 *   on it as it starts.
 * - Attributes that aren't given are none, not an error.
 * - A slot drawn in more than one place (a part that is one element or another) is held in one template and drawn from
 *   it: Angular fills only the last of two <ng-content>.
 * - A <textarea>'s value is set on the field: as an attribute, it does nothing.
 */
export function fixAngular(code) {
  let out = code
    .replace(/@ViewChild\("((?!elRef\d)\w+)"\)/g, '@ViewChild("$1", { static: true })')
    .replaceAll("Object.keys(target)", "Object.keys(target ?? {})")
    .replace(/(<textarea\b[^>]*?)\[attr\.value\]="(\w+)"/g, "$1[value]=\"$2 ?? ''\"");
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
