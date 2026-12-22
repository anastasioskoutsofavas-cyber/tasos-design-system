import * as parts from "@tasos/vue";
import "@tasos/cases/frame.css";
import "@tasos/vue/styles.css";
import type { Run } from "@tasos/cases";
import { createApp, h, reactive, type Component } from "vue";
import { asked, fieldProps } from "../asked.js";

const all = parts as unknown as Record<string, Component>;
const drawings = asked();
const given = reactive(drawings.map(({ props }) => ({ ...props })));

const app = createApp(() =>
  drawings.map(({ name, text, slots, value, frame }, i) => {
    const draw = (content: readonly Run[]) => () =>
      content.map((run) =>
        typeof run === "string"
          ? run
          : "href" in run
            ? h(all.Link, { href: run.href }, () => run.text)
            : h(all.TextField, fieldProps(run.field, value)),
      );
    const filled = Object.fromEntries(Object.entries(slots).map(([slot, content]) => [slot, draw(content)]));
    return h(frame.tag, frame.attributes, h(all[name], given[i], { ...filled, ...(text ? { default: draw(text) } : {}) }));
  }),
);
app.mount("#root");
window.drawn = { set: (at, props) => Object.assign(given[at], props), remove: () => app.unmount() };
