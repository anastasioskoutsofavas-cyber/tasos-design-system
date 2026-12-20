// A story from a case: its props as args, its text as children, its starting value as defaultValue, its theme, and
// the focus when it is shown tabbed to.
import { cases, type Atom, type Case } from "@tasos/cases";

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

export function story(atom: Atom, name: string) {
  const c = cases[atom].find((x) => x.name === name);
  if (!c) throw new Error(`No case ${atom}/${name}`);
  return {
    args: { ...c.props, ...(c.text === undefined ? {} : { children: c.text }), ...(c.value === undefined ? {} : { defaultValue: c.value }) },
    parameters: { theme: c.theme ?? "light", docs: { description: { story: described(c, "React") } } },
    ...(c.state === "focus-visible" ? { play: tabbedTo } : {}),
  };
}
