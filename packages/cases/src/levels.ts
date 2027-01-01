import type { Part } from "./index.js";

/** How far up the system a part is: made of nothing smaller, of a few atoms, or a whole piece of a page. */
export type Level = "atoms" | "molecules" | "organisms";

/** Every part's level. A part with cases and no level here doesn't compile. */
export const levels: Record<Part, Level> = {
  cursor: "atoms",
  glyph: "atoms",
  key: "atoms",
  lights: "atoms",
  link: "atoms",
  "text-field": "atoms",
  "theme-switch": "atoms",
  chip: "molecules",
  filter: "molecules",
  flow: "molecules",
  "input-box": "molecules",
  legend: "molecules",
  message: "molecules",
  "path-title": "molecules",
  "question-picker": "molecules",
  result: "molecules",
  status: "molecules",
  "status-line": "molecules",
  tags: "molecules",
  "title-bar": "molecules",
  "view-switch": "molecules",
  "work-item": "molecules",
  diagram: "organisms",
  footer: "organisms",
  nav: "organisms",
  printout: "organisms",
  terminal: "organisms",
  window: "organisms",
  "word-portrait": "organisms",
  "work-list": "organisms",
  "work-table": "organisms",
};
