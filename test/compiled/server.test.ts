// Every compiled part is drawn on a server first (Nuxt, SvelteKit, Angular's own), where there is no window and no
// document: it draws its markup, and its behaviour waits for the browser.
import "@angular/compiler";
import { Component, provideZonelessChangeDetection, reflectComponentType, type Type } from "@angular/core";
import { bootstrapApplication, type BootstrapContext } from "@angular/platform-browser";
import { provideServerRendering, renderApplication } from "@angular/platform-server";
import * as angular from "@tasos/angular";
import { cases } from "@tasos/cases";
import { compiled, pascal } from "@tasos/mitosis/parts";
import * as svelte from "@tasos/svelte";
import * as vue from "@tasos/vue";
import { render } from "svelte/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSSRApp, h, type Component as VueComponent } from "vue";
import { renderToString } from "vue/server-renderer";
import { ofCase } from "./asked.js";

/** The busiest case of each part, by its settings: what spins, reads or answers. */
const props = (part: (typeof compiled)[number]) => {
  const given = ofCase(part, cases[part][0]).props;
  return part === "status" ? { ...given, spin: true } : part === "path-title" || part === "nav" ? { ...given, reading: true } : given;
};

describe("drawn on a server", () => {
  const timers = vi.fn();
  const own = globalThis.setInterval;
  beforeAll(() => {
    globalThis.setInterval = ((...of: Parameters<typeof own>) => (timers(), own(...of))) as typeof own;
  });
  afterAll(() => {
    globalThis.setInterval = own;
  });

  for (const part of compiled) {
    const name = pascal(part);
    const mark = `data-part="${part}"`;

    it(`${name}, in Vue`, async () => {
      const app = createSSRApp({ render: () => h((vue as unknown as Record<string, VueComponent>)[name], props(part)) });
      expect(await renderToString(app)).toContain(mark);
    });

    it(`${name}, in Svelte`, () => {
      const drawn = render((svelte as unknown as Record<string, Parameters<typeof render>[0]>)[name], { props: props(part) } as never);
      expect(drawn.body).toContain(mark);
    });

    it(`${name}, in Angular`, async () => {
      const type = (angular as unknown as Record<string, Type<unknown>>)[name];
      const { selector } = reflectComponentType(type)!;
      const given = props(part);
      const App = Component({
        selector: "app-root",
        imports: [type],
        template: `<${selector} ${Object.keys(given).map((k) => `[${k}]="given.${k}"`).join(" ")}></${selector}>`,
      })(class { given = given } as Type<unknown>) as unknown as Type<unknown>;
      const html = await renderApplication(
        (context: BootstrapContext) =>
          bootstrapApplication(App, { providers: [provideServerRendering(), provideZonelessChangeDetection()] }, context),
        { document: "<app-root></app-root>" },
      );
      expect(html).toContain(mark);
    });
  }

  it("starts no timer there", () => {
    expect(timers).not.toHaveBeenCalled();
  });
});
