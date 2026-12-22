// What a compiled twin page is asked for: the case in ?case=, with the page in the case's theme, and the case taken
// apart as every framework's page needs it.
import "@tasos/cases/frame.css";
import { cases, frameOf, runs, type Case, type Content, type Part, type Run } from "@tasos/cases";

const pascal = (kebab: string) => kebab.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase());
const fielded = (content: Content | undefined) =>
  content !== undefined && runs(content).some((r) => typeof r !== "string" && "field" in r);

export type Asked = {
  /** The component's name in its package. */
  name: string;
  props: Record<string, unknown>;
  text?: readonly Run[];
  slots: Record<string, readonly Run[]>;
  /** What a field in the content starts with. */
  value?: string;
  frame: ReturnType<typeof frameOf>;
};

/** Writes what a part tells its page where a test can read it. */
const heard = (word: string) => {
  const pre = document.querySelector("[data-heard]") ?? document.body.appendChild(document.createElement("pre"));
  pre.setAttribute("data-heard", "");
  pre.append(`${word}\n`);
};

/** What no case shows: ?probe= draws one of these. */
const probes: Record<string, Pick<Asked, "name" | "props"> & Partial<Asked>> = {
  // Nothing given: what is on by default stays on, though Vue takes a true-or-false prop that isn't given for false.
  "cursor-default": { name: "Cursor", props: {} },
  // Words that look like markup or a template's own marks.
  "chip-marks": { name: "Chip", props: { kind: "<i>" }, text: [`"<b>" & {{x}} {y}`] },
  // A footer's words as props, in place of its slots.
  "footer-words": { name: "Footer", props: { command: "git clone notes", comment: " # {{x}} <b>" }, text: ["© 2026"] },
  "status-line": {
    name: "StatusLine",
    props: { label: "Status", items: [{ text: "? to write to me", action: "write" }], onAction: heard },
  },
};

export function asked(): Asked {
  const query = new URLSearchParams(location.search);
  const probe = query.get("probe");
  if (probe) {
    if (!probes[probe]) throw new Error(`No probe ${probe}`);
    return { slots: {}, frame: { tag: "div", attributes: { "data-probe": probe } }, ...probes[probe] };
  }
  const id = query.get("case") ?? "";
  const [part, name] = id.split("/") as [Part, string];
  const c: Case | undefined = cases[part]?.find((x) => x.name === name);
  if (!c) throw new Error(`No case ${id}`);
  document.documentElement.dataset.theme = c.theme ?? "light";
  const inside = [c.text, ...Object.values(c.slots ?? {})].some(fielded);
  // The compiled versions call React's and Astro's `as` `tag`: `as` is a reserved word in Angular's templates.
  const { as, ...props } = c.props;
  return {
    name: pascal(part),
    props: { ...props, ...(as === undefined ? {} : { tag: as }), ...(c.value !== undefined && !inside ? { value: c.value } : {}) },
    text: c.text === undefined ? undefined : runs(c.text),
    slots: Object.fromEntries(Object.entries(c.slots ?? {}).map(([slot, x]) => [slot, runs(x)])),
    value: c.value,
    frame: frameOf(part, c),
  };
}

/** A field in the content, one line or two that grow to four, as the other twin pages draw it. */
export const fieldProps = (kind: "line" | "lines", value: string | undefined) => ({
  ...(kind === "lines" ? { multiline: true, lines: [2, 4] } : { lines: 1 }),
  ...(value === undefined ? {} : { value }),
});
