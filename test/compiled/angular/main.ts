import "@angular/compiler";
import { createComponent, provideZonelessChangeDetection, reflectComponentType, type ComponentRef, type Type } from "@angular/core";
import { createApplication } from "@angular/platform-browser";
import * as parts from "@tasos/angular";
import "@tasos/angular/styles.css";
import "@tasos/cases/frame.css";
import type { Run } from "@tasos/cases";
import { asked, fieldProps } from "../asked.js";

const all = parts as unknown as Record<string, Type<unknown>>;
const app = await createApplication({ providers: [provideZonelessChangeDetection()] });

/** Draws a part with its slots filled, each by the attribute it is chosen by. */
function draw(part: Type<unknown>, inputs: Record<string, unknown>, filled: Record<string, Node[]>): ComponentRef<unknown> {
  const { ngContentSelectors, inputs: known } = reflectComponentType(part)!;
  const made = createComponent(part, {
    environmentInjector: app.injector,
    projectableNodes: ngContentSelectors.map((s) => filled[s === "*" ? "default" : s.slice(1, -1)] ?? []),
  });
  for (const [input, x] of Object.entries(inputs)) made.setInput(input, x);
  // Angular can't tell a part that a slot is filled, so an app does: [slotCommand]="true".
  const takes = new Set(known.map((i) => i.propName));
  for (const slot of Object.keys(filled)) {
    const told = `slot${slot[0].toUpperCase()}${slot.slice(1)}`;
    if (takes.has(told)) made.setInput(told, true);
  }
  app.attachView(made.hostView);
  return made;
}
const nodeOf = (made: ComponentRef<unknown>): Node => made.location.nativeElement;

const drawings = asked().map(({ name, props, text, slots, value, frame }) => {
  const content = (runs: readonly Run[]): Node[] =>
    runs.map((run) =>
      typeof run === "string"
        ? document.createTextNode(run)
        : "href" in run
          ? nodeOf(draw(all.Link, { href: run.href }, { default: [document.createTextNode(run.text)] }))
          : nodeOf(draw(all.TextField, fieldProps(run.field, value), {})),
    );
  const filled = Object.fromEntries(Object.entries(slots).map(([slot, runs]) => [slot, content(runs)]));
  const made = draw(all[name], props, { ...filled, ...(text ? { default: content(text) } : {}) });
  const holder = document.createElement(frame.tag);
  for (const [attribute, x] of Object.entries(frame.attributes)) holder.setAttribute(attribute, x);
  holder.append(nodeOf(made));
  document.getElementById("root")!.append(holder);
  return made;
});
app.tick();
window.drawn = {
  set(at, props) {
    for (const [input, x] of Object.entries(props)) drawings[at].setInput(input, x);
    app.tick();
  },
  remove: () => drawings.forEach((made) => made.destroy()),
};
