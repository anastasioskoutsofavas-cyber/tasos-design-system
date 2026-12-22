import type { DiagramSpec } from "@tasos/diagram";
import type { Case, Prop } from "./case.js";

/** A drawing, as a case's prop: plain data all the way down. */
const spec = (s: DiagramSpec) => ({ spec: s as unknown as Prop });

/**
 * A made-up desk's flow, in three lanes: a person, an agent, a check in focus, a tool, what it makes and who reads it.
 * Its lines: one with words and a tool, one both ways, one logged, one back up and one with nothing said. It is laid
 * out in the 928px a framed board leaves.
 */
const lanes: DiagramSpec = {
  name: "lanes",
  title: "From a note to a page",
  lanes: ["People", "Desk", "Notes\nand files"],
  logged: "Kept in the notes",
  steps: [
    { name: "Writer", kind: "person", sub: "has an idea", detail: "Writes a line down before it goes", lane: 0, x: 108, w: 148 },
    {
      name: "Draft",
      kind: "agent",
      as: "Skill",
      sub: "in plain words",
      detail: "Turns the line into a page, in plain words",
      tools: ["Editor"],
      lane: 1,
      x: 108,
      w: 148,
    },
    {
      name: "Check",
      kind: "check",
      focal: true,
      sub: ["every fact", "and every link"],
      detail: "Reads the page again: every fact and every link",
      tools: ["Editor", "Queue"],
      lane: 1,
      x: 340,
      w: 180,
    },
    { name: "Notes", kind: "tool", sub: "what was changed", lane: 2, x: 340, w: 180 },
    { name: "Page", kind: "made", focal: true, sub: "ready to read", detail: "A page, ready to read", tools: ["Editor"], lane: 1, x: 700, w: 160 },
    { name: "Reader", kind: "person", sub: "writes back", lane: 0, x: 700, w: 160 },
  ],
  lines: [
    { from: 0, to: 1, label: "a line" },
    { from: 1, to: 2 },
    { from: 2, to: 3, both: true, label: "in step", tools: ["Queue"] },
    { from: 1, to: 3, kind: "logged", turn: "down", label: "kept", side: "left" },
    { from: 2, to: 4, label: "ready", tools: ["Queue"] },
    { from: 4, to: 5, label: "sent", tools: ["Mail"] },
    { from: 5, to: 0, label: "a question" },
  ],
};

/** Three steps in a row, with no lanes, no frame, no caption and no tools. */
const plain: DiagramSpec = {
  name: "plain",
  title: "Three steps",
  steps: [
    { name: "Writer", kind: "person", lane: 0, x: 0, w: 120 },
    { name: "Draft", kind: "agent", lane: 0, x: 160, w: 120 },
    { name: "Notes", kind: "tool", lane: 0, x: 320, w: 120 },
  ],
  lines: [
    { from: 0, to: 1 },
    { from: 1, to: 2 },
  ],
};

/** A step that says all a step can: its tools, two sub lines and a detail. */
const detail: DiagramSpec = {
  name: "detail",
  title: "One step",
  steps: [
    {
      name: "Check",
      kind: "check",
      sub: ["every fact", "and every link"],
      detail: "Reads the page again: every fact and every link",
      tools: ["Editor", "Queue"],
      lane: 0,
      x: 0,
      w: 180,
    },
  ],
  lines: [],
};

const framed: DiagramSpec = {
  ...lanes,
  name: "framed",
  frame: "One desk",
  caption: "Every page starts as a line, and every change is kept.",
};

/** The room a drawing is given: a board's, or a phone's column. The case's frame sets it. */
const board = { "data-diagram": "board" };
const column = { "data-diagram": "column" };

/**
 * A diagram: with lanes; plain; in a frame, with a caption; stacked, in a phone's column; a step with all it can say;
 * and on the dark page.
 */
export const diagram: Case[] = [
  { name: "lanes", props: spec(lanes), around: board },
  { name: "plain", props: spec(plain), around: board },
  { name: "framed", props: spec(framed), around: board },
  { name: "stacked", props: spec(lanes), around: column },
  { name: "detail", props: spec(detail), around: board },
  { name: "lanes-dark", props: spec(lanes), around: board, theme: "dark" },
];
