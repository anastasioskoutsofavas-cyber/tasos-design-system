import * as parts from "@tasos/vue";
import "@tasos/vue/styles.css";
import type { Run } from "@tasos/cases";
import { createApp, h, type Component } from "vue";
import { asked, fieldProps } from "../asked.js";

const { name, props, text, slots, value, frame } = asked();
const all = parts as unknown as Record<string, Component>;

const draw = (content: readonly Run[]) => () =>
  content.map((run) =>
    typeof run === "string"
      ? run
      : "href" in run
        ? h(all.Link, { href: run.href }, () => run.text)
        : h(all.TextField, fieldProps(run.field, value)),
  );
const filled = Object.fromEntries(Object.entries(slots).map(([slot, content]) => [slot, draw(content)]));

createApp(() =>
  h(frame.tag, frame.attributes, h(all[name], props, { ...filled, ...(text ? { default: draw(text) } : {}) })),
).mount("#root");
