// A story from a case: its props as args, its text in the default slot, its starting value as value, its theme, and
// the focus when it is shown tabbed to. A published Storybook takes a slot's content only as text, so a part whose
// cases hold more than words (links, fields, named slots) or need an element round the part is drawn by the drawer
// the Astro twin pages use, from its case, and its story is the twin page's drawing.
// Its controls are off: a published Storybook draws an Astro story once, when it is built.
import { cases, framed, type Case, type Part } from "@tasos/cases";
import { BASE, ORIGIN } from "../../../website/address.js";

const WEBSITE = `${ORIGIN}${BASE}`;

/** What a case shows, after the hand that built it, why its controls are off, and where what the part takes is said. */
function described(part: Part, c: Case): string {
  const state = { hover: " Under the pointer: move the pointer over it.", "focus-visible": " Tabbed to, as the keyboard reaches it." };
  return (
    `Hand-built in Astro.${c.state ? state[c.state] : ""}${c.theme === "dark" ? " On the dark page." : ""} ` +
    `A published Storybook draws an Astro story once, when it is built, so its controls are off; ` +
    `[its page on the website](${WEBSITE}${part}/) shows it live and says what it takes.`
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

/**
 * Whether a part's cases hold more than words (links, fields, or named slots), or need an element of their own round
 * the part (a page showing cards round a work list).
 */
export const drawn = (part: Part) =>
  (cases[part] as Case[]).some(
    (c) => c.slots !== undefined || (c.text !== undefined && typeof c.text !== "string") || c.around !== undefined,
  );

export function story(part: Part, name: string) {
  const c = cases[part].find((x) => x.name === name);
  if (!c) throw new Error(`No case ${part}/${name}`);
  const own = {
    ...c.props,
    ...(c.text === undefined ? {} : { slots: { default: c.text } }),
    ...(c.value === undefined ? {} : { value: c.value }),
  };
  return {
    // A case that needs its own element (a list round a list item, the page's attributes round a part that follows
    // them) is drawn in it, as the twin page draws it.
    args: drawn(part) ? { part, name, frame: framed(part, c) } : own,
    parameters: {
      theme: c.theme ?? "light",
      controls: { disable: true },
      docs: {
        description: { story: described(part, c) },
        // The table of what goes in would be the drawer's own (which part, which case), not the part's.
        ...(drawn(part) ? { components: { Controls: () => null } } : {}),
      },
    },
    ...(c.state === "focus-visible" ? { play: tabbedTo } : {}),
  };
}
