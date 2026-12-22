// A story from a case, drawn by Angular as the twin page draws it. Storybook asks for an element: the part's frame.
import type { Part } from "@tasos/cases";
import type { ApplicationRef } from "@angular/core";
import { angularApp, drawOne } from "../../test/compiled/angular/draw.js";
import { storyOf } from "../compiled/shared.js";

// One Angular app draws every story, made when the first is drawn.
let app: Promise<ApplicationRef> | undefined;

export const part = (name: string) => ({ parameters: { docs: { subtitle: `<tds-${name.replace(/\B[A-Z]/g, "-$&").toLowerCase()}>` } } });

export const story = (of: Part, name: string) => {
  const told = storyOf("Angular", of, name, (one, args) => {
    const place = document.createElement("div");
    place.style.display = "contents";
    void (app ??= angularApp()).then((angular) => {
      const { holder } = drawOne(angular, { ...one, props: args });
      place.append(holder);
      angular.tick();
    });
    return place;
  });
  const { play } = told;
  // The part is there a moment after its place is: the focus waits for it.
  if (play) told.play = async (context) => (await app, play(context));
  return told;
};
