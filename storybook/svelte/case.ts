// A story from a case, drawn by Svelte, by the page the twin tests use.
import * as parts from "@tasos/svelte";
import type { Part } from "@tasos/cases";
import One from "../../test/compiled/svelte/One.svelte";
import { storyOf } from "../compiled/shared.js";

export const part = (name: string) => ({ component: (parts as unknown as Record<string, unknown>)[name] });

export const story = (of: Part, name: string) =>
  storyOf("Svelte", of, name, (one, args) => ({ Component: One, props: { one, given: () => args } }));
