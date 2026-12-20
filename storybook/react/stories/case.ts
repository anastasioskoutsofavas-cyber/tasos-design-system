// A story from a case: its props as args, its content as children and its named slots as the props of the same
// names (words, the package's own links, and fields), its starting value as defaultValue, its theme, and the focus
// when it is shown tabbed to.
import { cases, frameOf, framed, runs, type Case, type Content, type Part } from "@tasos/cases";
import { Link, TextField } from "@tasos/react";
import { createElement, Fragment, type ComponentType, type ReactNode } from "react";

/** What a case shows, after the hand that built it. */
export function described(c: Case, hand: string): string {
  const state = { hover: " Under the pointer: move the pointer over it.", "focus-visible": " Tabbed to, as the keyboard reaches it." };
  return `Hand-built in ${hand}.${c.state ? state[c.state] : ""}${c.theme === "dark" ? " On the dark page." : ""}`;
}

/**
 * A case shown tabbed to: its part takes the focus as the keyboard gives it, ring and all. The part is the first thing
 * in the story that can take the focus.
 */
export async function tabbedTo({ canvasElement }: { canvasElement: HTMLElement }) {
  const part = canvasElement.querySelector<HTMLElement>("a[href], button, input, textarea");
  part?.focus({ focusVisible: true } as FocusOptions);
}

/** Whether a case's content holds a field: its value is then the field's, not the part's. */
const fielded = (c: Case) =>
  [c.text, ...Object.values(c.slots ?? {})].some(
    (x) => x !== undefined && runs(x).some((r) => typeof r !== "string" && "field" in r),
  );

/** Content drawn with the package's own parts: words, links, and a field holding the case's value. */
function content(c: Content, value: string | undefined): ReactNode {
  return runs(c).map((run, i) =>
    createElement(
      Fragment,
      { key: i },
      typeof run === "string"
        ? run
        : "href" in run
          ? createElement(Link, { href: run.href }, run.text)
          : createElement(TextField, {
              ...(run.field === "lines" ? { multiline: true as const, lines: [2, 4] as const } : { lines: 1 }),
              ...(value === undefined ? {} : { defaultValue: value }),
            }),
    ),
  );
}

export function story(part: Part, name: string) {
  const c = cases[part].find((x) => x.name === name);
  if (!c) throw new Error(`No case ${part}/${name}`);
  const value = fielded(c) ? undefined : c.value;
  const named = Object.fromEntries(Object.entries(c.slots ?? {}).map(([slot, x]) => [slot, content(x, c.value)]));
  return {
    args: {
      ...c.props,
      ...named,
      ...(c.text === undefined ? {} : { children: typeof c.text === "string" ? c.text : content(c.text, c.value) }),
      ...(value === undefined ? {} : { defaultValue: value }),
    },
    parameters: { theme: c.theme ?? "light", docs: { description: { story: described(c, "React") } } },
    ...(c.state === "focus-visible" ? { play: tabbedTo } : {}),
    // A case that needs its own element (a list round a list item, the page's attributes round a part that follows
    // them) is drawn in it, as the twin page draws it.
    ...(framed(part, c) ? { decorators: [inFrame(part, c)] } : {}),
  };
}

/** Draws a story in its case's own element. */
function inFrame(part: Part, c: Case) {
  const { tag, attributes } = frameOf(part, c);
  return (Story: ComponentType) => createElement(tag, attributes, createElement(Story));
}
