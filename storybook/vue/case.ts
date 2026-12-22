// A story from a case, drawn by Vue: its settings as args, its content in the part's slots.
import * as parts from "@tasos/vue";
import type { Part, Run } from "@tasos/cases";
import { h, type Component } from "vue";
import { fieldProps, type Asked } from "../../test/compiled/asked.js";
import { storyOf } from "../compiled/shared.js";

const all = parts as unknown as Record<string, Component>;

export const part = (name: string) => ({ component: all[name] });

function draw({ name, text, slots, value, frame }: Asked, args: Record<string, unknown>) {
  const content = (runs: readonly Run[]) => () =>
    runs.map((run) =>
      typeof run === "string"
        ? run
        : "href" in run
          ? h(all.Link, { href: run.href }, () => run.text)
          : h(all.TextField, fieldProps(run.field, value)),
    );
  const filled = Object.fromEntries(Object.entries({ ...slots, ...(text ? { default: text } : {}) }).map(([slot, runs]) => [slot, content(runs)]));
  return h(frame.tag, frame.attributes, h(all[name], args, filled));
}

export const story = (of: Part, name: string) => storyOf("Vue", of, name, (one, args) => () => draw(one, args));
