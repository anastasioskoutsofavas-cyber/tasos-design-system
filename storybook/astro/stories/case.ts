// A story from a case: its props as args, its text in the default slot, its starting value as value, its theme, and
// the focus when it is shown tabbed to.
// Its controls are off: a published Storybook draws an Astro story once, when it is built.
import { cases, type Atom, type Case } from "@tasos/cases";

const WEBSITE = "https://anastasioskoutsofavas-cyber.github.io/tasos-design-system/";

/** What a case shows, after the hand that built it, and why its controls are off. */
export function described(c: Case): string {
  const state = { hover: " Under the pointer: move the pointer over it.", "focus-visible": " Tabbed to, as the keyboard reaches it." };
  return (
    `Hand-built in Astro.${c.state ? state[c.state] : ""}${c.theme === "dark" ? " On the dark page." : ""} ` +
    `A published Storybook draws an Astro story once, when it is built, so its controls are off; ` +
    `[the website](${WEBSITE}) shows each component live.`
  );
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
    args: { ...c.props, ...(c.text === undefined ? {} : { slots: { default: c.text } }), ...(c.value === undefined ? {} : { value: c.value }) },
    parameters: { theme: c.theme ?? "light", controls: { disable: true }, docs: { description: { story: described(c) } } },
    ...(c.state === "focus-visible" ? { play: tabbedTo } : {}),
  };
}
