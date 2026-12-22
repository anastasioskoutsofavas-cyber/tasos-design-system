// Draws one part, by its case, with Angular: for the twin page and for the Angular Storybook.
import "@angular/compiler";
import { createComponent, provideZonelessChangeDetection, reflectComponentType, type ApplicationRef, type ComponentRef, type Type } from "@angular/core";
import { createApplication } from "@angular/platform-browser";
import * as parts from "@tasos/angular";
import type { Run } from "@tasos/cases";
import { fieldProps, type Asked } from "../asked.js";

const all = parts as unknown as Record<string, Type<unknown>>;

export const angularApp = (): Promise<ApplicationRef> => createApplication({ providers: [provideZonelessChangeDetection()] });

/** Draws a part with its slots filled, each by the attribute it is chosen by. */
function draw(app: ApplicationRef, part: Type<unknown>, inputs: Record<string, unknown>, filled: Record<string, Node[]>): ComponentRef<unknown> {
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


/** One case, drawn in its frame: the frame's element, and the part, to give new settings or take away. */
export function drawOne(app: ApplicationRef, { name, props, text, slots, value, frame }: Asked) {
  const content = (runs: readonly Run[]): Node[] =>
    runs.map((run) =>
      typeof run === "string"
        ? document.createTextNode(run)
        : "href" in run
          ? nodeOf(draw(app, all.Link, { href: run.href }, { default: [document.createTextNode(run.text)] }))
          : nodeOf(draw(app, all.TextField, fieldProps(run.field, value), {})),
    );
  const filled = Object.fromEntries(Object.entries(slots).map(([slot, runs]) => [slot, content(runs)]));
  const made = draw(app, all[name], props, { ...filled, ...(text ? { default: content(text) } : {}) });
  const holder = document.createElement(frame.tag);
  for (const [attribute, x] of Object.entries(frame.attributes)) holder.setAttribute(attribute, x);
  holder.append(nodeOf(made));
  return { holder, made };
}
