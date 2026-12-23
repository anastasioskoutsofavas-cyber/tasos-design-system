// What a compiled twin page is asked for: the case in ?case=, with the page in the case's theme, and the case taken
// apart as every framework's page needs it.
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

/** What a page can do to the parts it drew, for a test to call: window.drawn. */
export type Drawn = {
  /** Gives the part drawn at `at` some new settings. */
  set(at: number, props: Record<string, unknown>): void;
  /** Takes every part away. */
  remove(): void;
};
declare global {
  interface Window {
    drawn: Drawn;
  }
}

/** Writes what a part tells its page, a line each, where a test can read it. */
const hear = (line: string) => {
  const pre = document.querySelector("[data-heard]")!;
  pre.textContent = [pre.textContent, line].filter(Boolean).join("\n");
};

const fruit = [
  { value: "a", label: "Apples" },
  { value: "b", label: "Bread" },
  { value: "c", label: "Cheese" },
];
const reading = { name: "PathTitle", props: { path: "~/notes/reading", reading: true }, attributes: { "data-holder": "" } };

type Probe = Pick<Asked, "name" | "props"> & { text?: string; tag?: string; attributes?: Record<string, string> };

/** What no case shows: ?probe= draws one of these. */
const probes: Record<string, Probe[]> = {
  // Nothing given: what is on by default stays on, though Vue takes a true-or-false prop that isn't given for false.
  "cursor-default": [{ name: "Cursor", props: {} }],
  // Words that look like markup or a template's own marks.
  "chip-marks": [{ name: "Chip", props: { kind: "<i>" }, text: `"<b>" & {{x}} {y}` }],
  // A footer's words as props, in place of its slots.
  "footer-words": [{ name: "Footer", props: { command: "git clone notes", comment: " # {{x}} <b>" }, text: "© 2026" }],
  "status-line": [
    { name: "StatusLine", props: { label: "Status", items: [{ text: "? to write to me", action: "write" }], onAction: hear } },
  ],
  status: [{ name: "Status", props: { spin: true, note: "esc to stop" }, text: "Thinking…" }],
  theme: [{ name: "ThemeSwitch", props: {} }],
  // Fields that hold something to begin with, and a question with room for the visitor's own words.
  fields: [
    { name: "TextField", props: { value: "so far" } },
    { name: "TextField", props: { value: "so far", multiline: true } },
    { name: "QuestionPicker", props: { name: "q", question: "Which?", options: fruit, other: { label: "Something else", name: "own" } } },
  ],
  // What a page writes for a field that isn't disabled, or has no listener yet.
  attributes: [
    {
      name: "TextField",
      props: {
        attributes: { title: "a", disabled: false, required: undefined, readonly: null, "aria-invalid": false, class: "mine", onclick: undefined },
      },
    },
  ],
  // What makes a part that part, which a page can't replace, beside what it can.
  own: [
    { name: "ThemeSwitch", props: { attributes: { role: "link", type: "submit", "data-part": "mine", "aria-label": "Mine", title: "a" } } },
    { name: "Lights", props: { attributes: { "aria-hidden": "false", "data-part": "mine" } } },
    { name: "Nav", props: { items: [], attributes: { "data-part": "mine", id: "top" } } },
    { name: "Link", props: { attributes: { href: "#there", "data-part": "mine" } }, text: "There" },
  ],
  // A part that turns into another element, and one whose page puts its own word in place of the part's.
  turns: [
    { name: "Link", props: { href: "#own", attributes: { title: "a", href: "#mine" } }, text: "There" },
    { name: "TextField", props: { attributes: { "aria-label": "Yours", type: "email" } } },
    { name: "Lights", props: { attributes: { "aria-hidden": "false" } } },
  ],
  // Items of a list: Angular draws an element of its own round each.
  list: [
    { name: "Message", tag: "ul", props: { tag: "li" }, text: "Read the notes" },
    { name: "WorkItem", tag: "ol", props: { number: 1, symbol: "Re", href: "#reader", types: ["website"], did: "Read it" }, text: "The reader" },
  ],
  // A field with a style of the page's own.
  "field-style": [
    { name: "TextField", props: { attributes: { style: "width: 123px" } } },
    { name: "TextField", props: { multiline: true, lines: 3, attributes: { style: "width: 123px" } } },
  ],
  // A name with spaces, beside one that differs only in them.
  "question-names": ["your  day", "your-day", "your day", "your%20day", "\ud800cut", "after"].map((name) => ({ name: "QuestionPicker", props: { name, question: "How?", options: fruit } })),
  "question-picker": [
    {
      name: "QuestionPicker",
      props: {
        name: "first",
        question: "First?",
        options: fruit,
        other: { label: "Something else", name: "first-own" },
        onChange: (v: string) => hear(`first change ${v}`),
        onPick: (v: string) => hear(`first pick ${v}`),
        onEnter: () => hear("first enter"),
      },
    },
    {
      name: "QuestionPicker",
      tag: "form",
      props: {
        name: "second",
        question: "Second?",
        options: fruit,
        onChange: (v: string) => hear(`second change ${v}`),
        onPick: (v: string) => hear(`second pick ${v}`),
      },
    },
  ],
  // Each switch's view is the page's to keep, as it is in React.
  "view-switch": [
    { label: undefined, value: "list", views: [{ value: "list", label: "List" }, { value: "grid", label: "Grid" }] },
    { label: "Range", value: "day", views: [{ value: "day", label: "Day" }, { value: "week", label: "Week" }] },
  ].map((props, at) => ({
    name: "ViewSwitch",
    props: {
      ...props,
      onChange: (value: string) => {
        window.drawn.set(at, { value });
        hear(`${props.label ?? "View"} ${value}`);
      },
    },
  })),
  "reading-tall": [reading],
  "reading-short": [reading],
  "reading-hidden": [{ ...reading, attributes: { "data-holder": "", style: "display: none" } }],
};

function probed(probe: string): Asked[] {
  if (!probes[probe]) throw new Error(`No probe ${probe}`);
  document.body.append(Object.assign(document.createElement("pre"), { id: "heard" }));
  document.getElementById("heard")!.dataset.heard = "";
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    hear("second sent");
  });
  if (probe === "theme" && localStorage.getItem("theme") === "dark") document.documentElement.dataset.theme = "dark";
  if (probe.startsWith("reading")) {
    const page = document.body.appendChild(document.createElement("div"));
    page.style.height = probe === "reading-short" ? "100px" : "4000px";
  }
  return probes[probe].map(({ name, props, text, tag = "div", attributes = {} }) => ({
    name,
    props,
    text: text === undefined ? undefined : [text],
    slots: {},
    frame: { tag, attributes } as Asked["frame"],
  }));
}

export function asked(): Asked[] {
  const query = new URLSearchParams(location.search);
  const probe = query.get("probe");
  if (probe) return probed(probe);
  const id = query.get("case") ?? "";
  const [part, name] = id.split("/") as [Part, string];
  const c: Case | undefined = cases[part]?.find((x) => x.name === name);
  if (!c) throw new Error(`No case ${id}`);
  document.documentElement.dataset.theme = c.theme ?? "light";
  return [ofCase(part, c)];
}

/** A case taken apart: its component, its settings and what goes in each slot. */
export function ofCase(part: Part, c: Case): Asked {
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
