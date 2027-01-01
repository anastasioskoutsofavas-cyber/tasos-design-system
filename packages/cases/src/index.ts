import type { Case } from "./case.js";
import { chip } from "./chip.js";
import { cursor } from "./cursor.js";
import { diagram } from "./diagram.js";
import { filter } from "./filter.js";
import { flow } from "./flow.js";
import { footer } from "./footer.js";
import { glyph } from "./glyph.js";
import { inputBox } from "./input-box.js";
import { key } from "./key.js";
import { legend } from "./legend.js";
import { lights } from "./lights.js";
import { link } from "./link.js";
import { message } from "./message.js";
import { nav } from "./nav.js";
import { pathTitle } from "./path-title.js";
import { printout } from "./printout.js";
import { questionPicker } from "./question-picker.js";
import { result } from "./result.js";
import { status } from "./status.js";
import { statusLine } from "./status-line.js";
import { tags } from "./tags.js";
import { terminal } from "./terminal.js";
import { textField } from "./text-field.js";
import { themeSwitch } from "./theme-switch.js";
import { titleBar } from "./title-bar.js";
import { viewSwitch } from "./view-switch.js";
import { window } from "./window.js";
import { wordPortrait } from "./word-portrait.js";
import { workItem } from "./work-item.js";
import { workList } from "./work-list.js";
import { workTable } from "./work-table.js";

export { levels, type Level } from "./levels.js";
export { gardener } from "./terminal.js";
export { runs, type Case, type Content, type Item, type Prop, type Run } from "./case.js";

/** Every component's cases, by the component's name (its data-part). */
export const cases = {
  glyph,
  lights,
  cursor,
  key,
  link,
  "theme-switch": themeSwitch,
  "text-field": textField,
  message,
  result,
  status,
  "input-box": inputBox,
  "status-line": statusLine,
  "question-picker": questionPicker,
  "title-bar": titleBar,
  "path-title": pathTitle,
  "view-switch": viewSwitch,
  filter,
  "work-item": workItem,
  chip,
  flow,
  tags,
  legend,
  footer,
  nav,
  "work-list": workList,
  "work-table": workTable,
  diagram,
  window,
  printout,
  terminal,
  "word-portrait": wordPortrait,
} satisfies Record<string, Case[]>;

/** A component that has cases: an atom, a molecule or an organism. */
export type Part = keyof typeof cases;

/** The parts whose root is a list item: each of their cases is drawn in a list (`<ul role="list">`), not a `<div>`. */
export const listParts: readonly Part[] = ["work-item"];

/**
 * The parts built by hand in React and Astro only, which Mitosis doesn't compile: the ones that carry a behaviour of
 * their own from end to end. Vue, Svelte and Angular have no version of them.
 */
export const handBuiltOnly: readonly Part[] = ["filter", "work-table", "window", "printout", "terminal", "word-portrait"];

/** The element a case is drawn in: a list for a list part, else a `<div>`, named by the case, with its `around`. */
export function frameOf(part: Part, c: Case): { tag: "ul" | "div"; attributes: Readonly<Record<string, string>> } {
  const list = listParts.includes(part);
  return {
    tag: list ? "ul" : "div",
    attributes: { "data-case": `${part}/${c.name}`, ...(list ? { role: "list" } : {}), ...c.around },
  };
}

/** Whether a case needs its frame to be drawn at all: a list part's case, or one whose look follows the page round it. */
export const framed = (part: Part, c: Case): boolean => listParts.includes(part) || c.around !== undefined;
