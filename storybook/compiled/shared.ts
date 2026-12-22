// What the three compiled Storybooks share: a case taken apart, what is said of it, and its focus.
import { cases, type Part } from "@tasos/cases";
import { ofCase, type Asked } from "../../test/compiled/asked.js";
import { described, tabbedTo } from "../react/stories/case.js";

const how = {
  Vue: "Compiled by Mitosis to Vue, with one fix-up step.",
  Svelte: "Compiled by Mitosis to Svelte, in Svelte 4's syntax, with one fix-up step.",
  Angular: "Compiled by Mitosis to Angular, with one fix-up step.",
};

/** A story from a case, but for how its framework draws it: `render` gets the case and the settings as they are now. */
export function storyOf<Drawn>(
  framework: keyof typeof how,
  part: Part,
  name: string,
  render: (one: Asked, args: Record<string, unknown>) => Drawn,
) {
  const c = cases[part].find((x) => x.name === name);
  if (!c) throw new Error(`No case ${part}/${name}`);
  const one = ofCase(part, c);
  const said = described(c, framework).replace(`Hand-built in ${framework}.`, how[framework]);
  return {
    args: one.props,
    render: (args: Record<string, unknown>) => render(one, args),
    parameters: { theme: c.theme ?? "light", docs: { description: { story: said } } },
    ...(c.state === "focus-visible" ? { play: tabbedTo } : {}),
  };
}
