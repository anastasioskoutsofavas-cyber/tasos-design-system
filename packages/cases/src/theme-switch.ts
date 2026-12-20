import type { Case } from "./case.js";

/** The dark mode switch: off and on, under the pointer, from the keyboard, and from the keyboard on the dark page. */
export const themeSwitch: Case[] = [
  { name: "light", props: {} },
  { name: "dark", props: {}, theme: "dark" },
  { name: "hover", props: {}, state: "hover" },
  { name: "focus", props: {}, state: "focus-visible" },
  { name: "dark-focus", props: {}, state: "focus-visible", theme: "dark" },
];
