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

export function asked(): Asked {
  const id = new URLSearchParams(location.search).get("case") ?? "";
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
